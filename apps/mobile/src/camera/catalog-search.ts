function normalize(text:string){
 return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ');
}
export function matchesCamera(query:string,...terms:string[]){
 const text=normalize(terms.join(' '));
 return normalize(query).trim().split(/ +/).every(word=>text.includes(word));
}
