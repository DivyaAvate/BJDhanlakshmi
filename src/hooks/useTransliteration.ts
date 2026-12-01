import { useState, useEffect } from 'react';
import Sanscript from 'sanscript';

export function useTransliteration(text: string): { mrSearchTerm: string, hiSearchTerm: string, enSearchTerm: string } {
  const [mrTransliterated, setMrTransliterated] = useState('');
  const [hiTransliterated, setHiTransliterated] = useState('');

  let enSearchTerm = text;
  try {
    const itrans = Sanscript.t(text, 'devanagari', 'itrans');
    if (itrans) {
      // Convert to lowercase and strip trailing 'a' typical of IAST/ITRANS strict Devanagari mappings
      enSearchTerm = itrans.toLowerCase().replace(/a$/, '');
    }
  } catch (err) {
    console.error('Error generating English transliteration:', err);
  }

  useEffect(() => {
    if (!text.trim()) {
      setMrTransliterated('');
      setHiTransliterated('');
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const [mrResponse, hiResponse] = await Promise.all([
          fetch(
            `https://inputtools.google.com/request?text=${encodeURIComponent(
              text
            )}&itc=mr-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage`
          ),
          fetch(
            `https://inputtools.google.com/request?text=${encodeURIComponent(
              text
            )}&itc=hi-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage`
          )
        ]);

        const mrData = await mrResponse.json();
        const hiData = await hiResponse.json();
        
        if (mrData[0] === 'SUCCESS' && mrData[1] && mrData[1][0] && mrData[1][0][1]) {
          setMrTransliterated(mrData[1][0][1][0] || '');
        }
        if (hiData[0] === 'SUCCESS' && hiData[1] && hiData[1][0] && hiData[1][0][1]) {
          setHiTransliterated(hiData[1][0][1][0] || '');
        }
      } catch (error) {
        console.error('Transliteration failed:', error);
        setMrTransliterated('');
        setHiTransliterated('');
      }
    }, 300); // Debounce delay

    return () => clearTimeout(timer);
  }, [text]);

  return { mrSearchTerm: mrTransliterated, hiSearchTerm: hiTransliterated, enSearchTerm };
}

export function matchSearch(dbValue: any, term: string, mrTerm: string, enTerm: string, hiTerm: string = ''): boolean {
  if (!dbValue) return false;
  
  const val = String(dbValue).toLowerCase();
  term = term.toLowerCase();
  mrTerm = mrTerm ? mrTerm.toLowerCase() : term;
  enTerm = enTerm ? enTerm.toLowerCase() : term;
  hiTerm = hiTerm ? hiTerm.toLowerCase() : term;
  
  if (val.includes(term)) return true;
  if (val.includes(mrTerm)) return true;
  if (val.includes(hiTerm)) return true;
  if (val.includes(enTerm)) return true;
  
  // Fuzzy fallback for Indian names (handles schwa deletion, anusvara variations, etc.)
  if (enTerm.length > 2) {
    const normalize = (s: string) => {
      return s.replace(/a/g, '')  // strip 'a's (schwa)
              .replace(/m/g, 'n') // normalize anusvara (m to n)
              .replace(/v/g, 'w') // v and w are often interchangeable
              .replace(/ee/g, 'i') // ee and i
              .replace(/oo/g, 'u') // oo and u
              .replace(/sh/g, 's'); // sh and s
    };
    
    if (normalize(val).includes(normalize(enTerm))) return true;
  }
  
  return false;
}
