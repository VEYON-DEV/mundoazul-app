function path(uri:string):string|null{
  try{
    const url=new URL(uri);if(url.protocol!=='file:'||url.host||url.search||url.hash)return null;
    const decoded=decodeURIComponent(url.pathname);
    if(decoded.includes('\0')||decoded.split(/[\\/]/).some(part=>part==='..'||part==='.'))return null;
    return decoded;
  }catch{return null;}
}
/** Camera/app-cache URIs only; gallery content, network URLs and path escapes are never deleted. */
export function isCacheImage(uri:string,cacheUri:string):boolean{
  const target=path(uri),root=path(cacheUri);return Boolean(target&&root&&target.startsWith(root.replace(/\/?$/,'/'))&&/\.(?:jpe?g|png|webp)$/i.test(target));
}
export function isOwnedAvatarPhoto(uri:string,folderUri:string):boolean{
  const target=path(uri),root=path(folderUri);if(!target||!root)return false;
  return target.startsWith(root.replace(/\/?$/,'/'))&&/^[a-f0-9-]{36}\.jpg$/.test(target.slice(root.replace(/\/?$/,'/').length));
}
