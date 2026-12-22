const normalized=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().trim()

export function filterScheduleItems(items,{query='',kind='all',hideCompleted=false}={}){
  const term=normalized(query)
  return items.filter(row=>(kind==='all'||row.kind===kind)&&(!hideCompleted||!row.completed)&&(!term||normalized(row.title).includes(term)))
}

export function selectVisibleWork(selected,visible,checked){
  const keys=new Set(visible.map(row=>row.key))
  return checked?[...new Set([...selected,...keys])]:selected.filter(key=>!keys.has(key))
}
