import { planLabel } from './planner.js'

export const planLibraryDefaults={query:'',date:'',type:'all',sort:'recent'}
export function filterSavedPlans(plans,settings={}){
  const options={...planLibraryDefaults,...settings},normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().trim(),query=normalize(options.query)
  const rows=plans.filter(row=>!row.archived&&(!options.date||row.date===options.date)&&(options.type==='recovered'?row.restored:options.type==='standard'?!row.restored:true)&&(!query||normalize(`${planLabel(row)} ${row.date}`).includes(query)))
  return rows.sort((a,b)=>{
    const compared=options.sort==='date-asc'?a.date.localeCompare(b.date):options.sort==='date-desc'?b.date.localeCompare(a.date):String(b.updated_at||'').localeCompare(String(a.updated_at||''))
    return compared||String(a.id).localeCompare(String(b.id))
  })
}
