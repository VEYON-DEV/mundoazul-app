/** Published aliases are append-only. Never derive them from runtime enum order. */
export const AVATAR_ALIASES={
  "faceShape": {
    "CA-01": "redonda",
    "CA-02": "cuadrada",
    "CA-03": "ovalada",
    "CA-04": "corazon"
  },
  "eyes": {
    "OJ-01": "normales",
    "OJ-02": "redondos",
    "OJ-03": "almendrados",
    "OJ-04": "sonrientes",
    "OJ-05": "serenos",
    "OJ-06": "caidos"
  },
  "brows": {
    "CE-01": "rectas",
    "CE-02": "arqueadas",
    "CE-03": "caidas",
    "CE-04": "anguladas"
  },
  "nose": {
    "NA-01": "recta",
    "NA-02": "respingada",
    "NA-03": "aguilena",
    "NA-04": "redonda"
  },
  "mouth": {
    "BO-01": "sonrisa",
    "BO-02": "amplia",
    "BO-03": "tranquila",
    "BO-04": "risa"
  },
  "lipstick": {
    "LA-01": "no",
    "LA-02": "rosado",
    "LA-03": "rojo",
    "LA-04": "coral",
    "LA-05": "vino"
  },
  "mark": {
    "MR-01": "ninguno",
    "MR-02": "lunar",
    "MR-03": "pecas"
  },
  "hairStyle": {
    "PE-01": "corto",
    "PE-02": "raya-lado",
    "PE-03": "peinado-atras",
    "PE-04": "tupe",
    "PE-05": "flequillo",
    "PE-06": "ondulado",
    "PE-07": "rizado",
    "PE-08": "permanente",
    "PE-09": "afro",
    "PE-10": "media-melena",
    "PE-11": "melena",
    "PE-12": "melena-larga",
    "PE-13": "mono",
    "PE-14": "recogido",
    "PE-15": "cola",
    "PE-16": "trenza",
    "PE-17": "entradas",
    "PE-18": "calvicie",
    "PE-19": "rapado",
    "PE-20": "calvo"
  },
  "facialHair": {
    "BA-01": "ninguno",
    "BA-02": "sombra",
    "BA-03": "bigote",
    "BA-04": "bigote-grueso",
    "BA-05": "chivo",
    "BA-06": "candado",
    "BA-07": "patillas",
    "BA-08": "barba-corta",
    "BA-09": "barba-completa"
  },
  "glasses": {
    "LE-01": "ninguno",
    "LE-02": "finos",
    "LE-03": "gruesos",
    "LE-04": "redondos",
    "LE-05": "lectura",
    "LE-06": "sol"
  },
  "top": {
    "RA-01": "camiseta",
    "RA-02": "polo",
    "RA-03": "camisa",
    "RA-04": "guayabera",
    "RA-05": "blusa",
    "RA-06": "chompa",
    "RA-07": "chompa-v",
    "RA-08": "cardigan",
    "RA-09": "casaca",
    "RA-10": "chaqueta",
    "RA-11": "saco",
    "RA-12": "chaleco",
    "RA-13": "poncho",
    "RA-14": "vestido",
    "RA-15": "mandil",
    "RA-16": "buzo"
  },
  "pattern": {
    "ES-01": "liso",
    "ES-02": "rayas",
    "ES-03": "cuadros",
    "ES-04": "flores",
    "ES-05": "puntos",
    "ES-06": "andino"
  },
  "bottom": {
    "RB-01": "pantalon",
    "RB-02": "jean",
    "RB-03": "buzo",
    "RB-04": "bermuda",
    "RB-05": "falda",
    "RB-06": "falda-larga",
    "RB-07": "pollera"
  },
  "shoes": {
    "ZA-01": "zapatos",
    "ZA-02": "mocasines",
    "ZA-03": "zapatillas",
    "ZA-04": "sandalias",
    "ZA-05": "botas",
    "ZA-06": "pantuflas"
  },
  "hat": {
    "SO-01": "ninguno",
    "SO-02": "sombrero-paja",
    "SO-03": "sombrero-andino",
    "SO-04": "sombrero-ala",
    "SO-05": "gorra",
    "SO-06": "boina",
    "SO-07": "chullo",
    "SO-08": "panuelo-cabeza"
  },
  "neck": {
    "CU-01": "ninguno",
    "CU-02": "bufanda",
    "CU-03": "chal",
    "CU-04": "perlas",
    "CU-05": "collar",
    "CU-06": "corbata",
    "CU-07": "panuelo"
  },
  "ears": {
    "AE-01": "ninguno",
    "AE-02": "perla",
    "AE-03": "oro",
    "AE-04": "argollas"
  },
  "wrist": {
    "MU-01": "ninguno",
    "MU-02": "reloj",
    "MU-03": "pulsera",
    "MU-04": "ambos"
  },
  "hand": {
    "MA-01": "ninguno",
    "MA-02": "baston",
    "MA-03": "bolso",
    "MA-04": "canasta",
    "MA-05": "libro"
  }
} as const;
export const AVATAR_CATALOG_VERSION='avatar-pieces-4.1' as const;
export type AvatarSampleField=keyof typeof AVATAR_ALIASES;
export interface AvatarCatalogCell {alias:string;field:AvatarSampleField;id:string}
export interface AvatarCatalogSheet {id:string;field:AvatarSampleField;view:'busto'|'figura'|'detalle'|'upper'|'lower'|'feet';cols:4;cells:AvatarCatalogCell[]}
export function resolveAvatarAlias(alias:string):Pick<AvatarCatalogCell,'field'|'id'>|null{
  for(const [field,items]of Object.entries(AVATAR_ALIASES)){
    const id=(items as Record<string,string>)[alias];
    if(id)return {field:field as AvatarSampleField,id};
  }
  return null;
}
export function catalogSheets():readonly AvatarCatalogSheet[]{
  return Object.entries(AVATAR_ALIASES).flatMap(([field,items])=>{
    const cells=Object.entries(items).map(([alias,id])=>({alias,id,field:field as AvatarSampleField}));
    const view=field==='hand'||field==='ears'||field==='wrist'?'detalle':field==='bottom'?'lower':field==='shoes'?'feet':field==='top'||field==='pattern'?'upper':'busto';
    const sheets:AvatarCatalogSheet[]=[];
    for(let i=0;i<cells.length;i+=12)sheets.push({id:field+'-'+(i/12+1),field:field as AvatarSampleField,view,cols:4,cells:cells.slice(i,i+12)});
    return sheets;
  });
}
