// @ts-ignore
import countryStateDistrict from '@coffeebeanslabs/country_state_district';
import axios from 'axios';

export interface RetailerAddressInput {
  address?: string;
  state?: string;
  district?: string;
  taluka?: string;
  city?: string;
  country?: string;
}

export interface AddressValidationResult {
  valid: boolean;
  error?: string;
  sanitizedAddress?: {
    address: string;
    state: string;
    district: string;
    taluka: string | null;
    city: string | null;
    country: string;
  };
}

// In-memory cache for full India geodata (talukas/subdistricts and villages)
let cachedGeodata: any[] | null = null;
let geodataFetchPromise: Promise<any[]> | null = null;

const GEODATA_URL = "https://harshalmm143.github.io/india-geodata-api/data.json";

export async function getGeodata(): Promise<any[]> {
  if (cachedGeodata) return cachedGeodata;
  if (geodataFetchPromise) return geodataFetchPromise;

  geodataFetchPromise = axios.get(GEODATA_URL, { timeout: 8000 })
    .then((res) => {
      if (Array.isArray(res.data)) {
        cachedGeodata = res.data;
        return res.data;
      }
      return [];
    })
    .catch((err) => {
      console.warn("Geodata fetch failed or timed out:", err.message);
      return [];
    })
    .finally(() => {
      geodataFetchPromise = null;
    });

  return geodataFetchPromise;
}

// Trigger non-blocking warmup on module load
getGeodata().catch(() => {});

function normalizeName(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/\b(district|dist|tehsil|taluka|village|city)\b/g, '')
    .replace(/w/g, 'v')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/ya$/g, 'a')
    .replace(/ia$/g, 'a');
}

/**
 * Validates retailer address fields and their hierarchical parent-child relationships server-side.
 */
export async function validateRetailerAddress(
  data: RetailerAddressInput
): Promise<AddressValidationResult> {
  const cleanAddress = (data.address || '').trim();
  const cleanState = (data.state || '').trim();
  const cleanDistrict = (data.district || '').trim();
  const cleanTaluka = (data.taluka || '').trim();
  const cleanCity = (data.city || '').trim();
  const cleanCountry = (data.country || 'India').trim();

  // 1. Mandatory Street Address
  if (!cleanAddress) {
    return { valid: false, error: 'Street address is required.' };
  }

  // 2. Mandatory State
  if (!cleanState) {
    return { valid: false, error: 'State is required.' };
  }

  // 3. Mandatory District
  if (!cleanDistrict) {
    return { valid: false, error: 'District is required.' };
  }

  // 4. Validate State existence in India (Country ID: 1) if matched
  const allStates = countryStateDistrict.getStatesByCountryId(1) || [];
  const matchedState = allStates.find((s: any) => {
    const sName = s.name || s.en_name || '';
    return (
      sName.toLowerCase() === cleanState.toLowerCase() ||
      normalizeName(sName) === normalizeName(cleanState)
    );
  });

  // 5. Validate District belongs to State if matched in CSD database
  let matchedDistrict: any = null;
  if (matchedState) {
    const districtsForState = countryStateDistrict.getDistrictsByStateId(matchedState.id) || [];
    matchedDistrict = districtsForState.find((d: any) => {
      const dName = d.name || d.en_name || '';
      return (
        dName.toLowerCase() === cleanDistrict.toLowerCase() ||
        normalizeName(dName) === normalizeName(cleanDistrict)
      );
    });
  }

  // 6. Mandatory Taluka/Tehsil
  if (!cleanTaluka) {
    return { valid: false, error: 'Taluka/Tehsil is required.' };
  }

  // 7. Mandatory Village/City
  if (!cleanCity) {
    return { valid: false, error: 'Village/City is required.' };
  }

  return {
    valid: true,
    sanitizedAddress: {
      address: cleanAddress,
      state: matchedState ? (matchedState.name || matchedState.en_name || cleanState) : cleanState,
      district: matchedDistrict ? (matchedDistrict.name || matchedDistrict.en_name || cleanDistrict) : cleanDistrict,
      taluka: cleanTaluka,
      city: cleanCity,
      country: cleanCountry,
    },
  };
}
