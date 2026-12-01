import { useState, useEffect, useMemo, useCallback } from 'react';
// @ts-ignore
import countryStateDistrict from '@coffeebeanslabs/country_state_district';
// @ts-ignore
import {
  useFetchStates,
  useFetchDistrictsByState,
  useFetchSubDistrictsByDistrict,
  useFetchVillagesBySubDistrict,
} from 'geodata-utils';
import i18n from '../i18n';

export function normalizeGeoName(str: string): string {
  if (!str) return '';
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

export interface AddressCascadeValues {
  state?: string;
  district?: string;
  taluka?: string;
  city?: string;
}

export function useAddressCascade(initialValues?: AddressCascadeValues) {
  // All States from CountryStateDistrict (India = country ID 1)
  const allStates = useMemo(() => countryStateDistrict.getStatesByCountryId(1) || [], []);

  const [selectedStateId, setSelectedStateId] = useState<string>('');
  const [selectedStateName, setSelectedStateName] = useState<string>(initialValues?.state || '');

  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [selectedDistrictName, setSelectedDistrictName] = useState<string>(initialValues?.district || '');

  const [selectedTaluka, setSelectedTaluka] = useState<string>(initialValues?.taluka || '');
  const [selectedCity, setSelectedCity] = useState<string>(initialValues?.city || '');

  // Helper to resolve state/district IDs by string name
  const resolveIds = useCallback((stName: string, distName: string) => {
    let sId = '';
    let resolvedStateName = stName;
    if (stName && allStates.length > 0) {
      const normTargetState = normalizeGeoName(stName);
      const foundState = allStates.find((s: any) => {
        const n1 = normalizeGeoName(s.name);
        const n2 = normalizeGeoName(s.en_name || '');
        return n1 === normTargetState || n2 === normTargetState || n1.includes(normTargetState) || normTargetState.includes(n1);
      });
      if (foundState) {
        sId = String(foundState.id);
        resolvedStateName = foundState.name || foundState.en_name || stName;
      }
    }

    let dId = '';
    let resolvedDistrictName = distName;
    if (sId && distName) {
      const dList = countryStateDistrict.getDistrictsByStateId(Number(sId)) || [];
      const normTargetDist = normalizeGeoName(distName);
      const foundDist = dList.find((d: any) => {
        const n1 = normalizeGeoName(d.name);
        const n2 = normalizeGeoName(d.en_name || '');
        return n1 === normTargetDist || n2 === normTargetDist || n1.includes(normTargetDist) || normTargetDist.includes(n1);
      });
      if (foundDist) {
        dId = String(foundDist.id);
        resolvedDistrictName = foundDist.name || foundDist.en_name || distName;
      }
    }

    return { sId, resolvedStateName, dId, resolvedDistrictName };
  }, [allStates]);

  // Reset or initialize from a given data object
  const resetAddress = useCallback((data: AddressCascadeValues) => {
    const stName = (data.state || '').trim();
    const distName = (data.district || '').trim();
    const tkName = (data.taluka || '').trim();
    const ctName = (data.city || '').trim();

    const { sId, resolvedStateName, dId, resolvedDistrictName } = resolveIds(stName, distName);

    setSelectedStateId(sId);
    setSelectedStateName(resolvedStateName);
    setSelectedDistrictId(dId);
    setSelectedDistrictName(resolvedDistrictName);
    setSelectedTaluka(tkName);
    setSelectedCity(ctName);
  }, [resolveIds]);

  // Initial auto-resolution when allStates loads or initialValues change
  useEffect(() => {
    if (initialValues?.state && !selectedStateId && allStates.length > 0) {
      const { sId, resolvedStateName, dId, resolvedDistrictName } = resolveIds(
        initialValues.state,
        initialValues.district || ''
      );
      if (sId) {
        setSelectedStateId(sId);
        setSelectedStateName(resolvedStateName);
      }
      if (dId) {
        setSelectedDistrictId(dId);
        setSelectedDistrictName(resolvedDistrictName);
      }
      if (initialValues.taluka) setSelectedTaluka(initialValues.taluka);
      if (initialValues.city) setSelectedCity(initialValues.city);
    }
  }, [allStates, initialValues?.state, initialValues?.district, initialValues?.taluka, initialValues?.city, resolveIds, selectedStateId]);

  // Districts for currently selected State
  const districtsList = useMemo(() => {
    if (!selectedStateId) return [];
    return countryStateDistrict.getDistrictsByStateId(Number(selectedStateId)) || [];
  }, [selectedStateId]);

  // Geodata hook integration for Talukas and Villages
  const geodataStates: string[] = useFetchStates() || [];

  const matchedGeodataStateName = useMemo(() => {
    if (!selectedStateId || geodataStates.length === 0) return selectedStateName;
    const selectedStateObj = allStates.find((s: any) => String(s.id) === selectedStateId);
    if (!selectedStateObj) return selectedStateName;
    const enName = selectedStateObj.en_name || selectedStateObj.name || '';
    const normSelected = normalizeGeoName(enName);
    const matched = geodataStates.find((s: string) => {
      const normS = normalizeGeoName(s);
      return normS === normSelected || normS.includes(normSelected) || normSelected.includes(normS);
    });
    return matched || enName || selectedStateName;
  }, [selectedStateId, selectedStateName, allStates, geodataStates]);

  const geodataDistricts: string[] = useFetchDistrictsByState(matchedGeodataStateName) || [];

  const matchedGeodataDistrictName = useMemo(() => {
    if (!selectedDistrictId || geodataDistricts.length === 0) return selectedDistrictName;
    const selectedDistrictObj = districtsList.find((d: any) => String(d.id) === selectedDistrictId);
    if (!selectedDistrictObj) return selectedDistrictName;
    const enName = selectedDistrictObj.en_name || selectedDistrictObj.name || '';
    const normSelected = normalizeGeoName(enName);
    const matched = geodataDistricts.find((d: string) => {
      const normD = normalizeGeoName(d);
      return normD === normSelected || normD.includes(normSelected) || normSelected.includes(normD);
    });
    return matched || enName || selectedDistrictName;
  }, [selectedDistrictId, selectedDistrictName, districtsList, geodataDistricts]);

  const talukas: string[] = useFetchSubDistrictsByDistrict(matchedGeodataStateName, matchedGeodataDistrictName) || [];
  const villages: string[] = useFetchVillagesBySubDistrict(matchedGeodataStateName, matchedGeodataDistrictName, selectedTaluka) || [];

  const isGeodataLoading = useMemo(() => {
    if (selectedStateId && geodataStates.length === 0) return true;
    if (selectedDistrictId && matchedGeodataStateName && geodataDistricts.length === 0) return true;
    return false;
  }, [selectedStateId, selectedDistrictId, geodataStates, geodataDistricts, matchedGeodataStateName]);

  // Multilingual name display helper
  const currentLanguage = i18n.resolvedLanguage || 'en';
  const localName = useCallback((obj: {
    en_name?: string;
    hi_name?: string;
    mr_name?: string;
    name: string;
  }) => {
    if (!obj) return '';
    if (currentLanguage === 'hi' && obj.hi_name) return obj.hi_name;
    if (currentLanguage === 'mr' && obj.mr_name) return obj.mr_name;
    return obj.en_name || obj.name || '';
  }, [currentLanguage]);

  // Handlers for user select actions that maintain clean cascading resets
  const handleSelectState = useCallback((val: string) => {
    const selected = allStates.find((s: any) => String(s.id) === val);
    setSelectedStateId(val);
    setSelectedStateName(selected ? (selected.name || selected.en_name || '') : '');
    setSelectedDistrictId('');
    setSelectedDistrictName('');
    setSelectedTaluka('');
    setSelectedCity('');
  }, [allStates]);

  const handleSelectDistrict = useCallback((val: string) => {
    const selected = districtsList.find((d: any) => String(d.id) === val);
    setSelectedDistrictId(val);
    setSelectedDistrictName(selected ? (selected.name || selected.en_name || '') : '');
    setSelectedTaluka('');
    setSelectedCity('');
  }, [districtsList]);

  const handleSelectTaluka = useCallback((val: string) => {
    setSelectedTaluka(val);
    setSelectedCity('');
  }, []);

  const handleSelectCity = useCallback((val: string) => {
    setSelectedCity(val);
  }, []);

  return {
    allStates,
    selectedStateId,
    selectedStateName,
    setSelectedStateId,
    handleSelectState,

    districtsList,
    selectedDistrictId,
    selectedDistrictName,
    setSelectedDistrictId,
    handleSelectDistrict,

    talukas,
    selectedTaluka,
    setSelectedTaluka,
    handleSelectTaluka,

    villages,
    selectedCity,
    setSelectedCity,
    handleSelectCity,

    isGeodataLoading,
    localName,
    resetAddress,
  };
}
