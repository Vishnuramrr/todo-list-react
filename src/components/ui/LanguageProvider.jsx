import { createContext,useContext,useEffect,useMemo } from 'react'
import { translate } from '../../lib/i18n'

const LanguageContext=createContext({language:'en',locale:'en-IN',t:(text,values)=>translate('en',text,values)})
export function LanguageProvider({language,children}){
  const value=useMemo(()=>({language,locale:language==='hi'?'hi-IN':'en-IN',t:(text,values)=>translate(language,text,values)}),[language])
  useEffect(()=>{document.documentElement.lang=language;return()=>{document.documentElement.lang='en'}},[language])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
export const useLanguage=()=>useContext(LanguageContext)
