// Temporary UI state only. Nothing is written to browser storage or databases.
export function createViewSessionMemory(){
  let owner=null,generation=0,value=null
  return {open(nextOwner){
    if(owner!==nextOwner){owner=nextOwner;generation++;value=null}
    const opened=generation
    return {
      get snapshot(){return opened===generation&&owner?structuredClone(value):null},
      remember(snapshot){if(opened!==generation||!owner)return false;value=structuredClone(snapshot);return true},
    }
  }}
}
