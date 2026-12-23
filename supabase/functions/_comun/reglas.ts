// GENERADO por supabase/generar_ts.py desde ingesta/parser.py y ingesta/categorias.py. No editar a mano.
export const PATRONES: Record<string, string> = {
 "A": "compra en el comercio\\s+(?<c>.+?)\\s+con (?:tu|la) tarjeta(?: de [\\p{L}\\p{N}_]+)?\\s+terminaci[oó]n\\s*\\**\\s*(?<tj>\\d{3,4}).{0,40}?monto de\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*(?<mon>MXN|USD|EUR|MXP)?.{0,20}?El\\s+(?<f>\\d{2}/\\d{2}/\\d{4})(?:\\s+a las\\s+(?<h>\\d{1,2}:\\d{2}))?",
 "C": "terminaci[oó]n:?\\s*\\**\\s*(?<tj>\\d{3,4})\\b[^$]{0,80}?Monto:\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*(?<mon>MXN|USD|EUR)?\\s*Comercio:\\s*(?<c>.+?)\\s+Fecha y hora:\\s*(?<f>\\d{2}/\\d{2}/\\d{4}),?\\s+(?<h>\\d{1,2}:\\d{2})",
 "C2": "cashback en tu Cuenta Santander\\s*(?<tj>\\d{3,4})\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*(?<mon>MXN|USD|EUR)?\\s*(?<c>.+?)\\s+(?<f>\\d{2}/\\d{2}/\\d{4})\\s+(?<h>\\d{1,2}:\\d{2})",
 "C3": "compra con tu tarjeta de [\\p{L}\\p{N}_]+ terminaci[oó]n:?\\s*\\**\\s*(?<tj>\\d{3,4})\\s+por\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*(?<mon>MXN|M\\.N\\.|USD|EUR)?\\s+en el comercio\\s+(?<c>.+?),?\\s+el\\s+(?<d>\\d{1,2}) de (?<mes>\\d{1,2}) del (?<a>\\d{4})(?:\\s+a las\\s+(?<h>\\d{1,2}:\\d{2}))?",
 "B": "compra por\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?).{0,80}?terminaci[oó]n\\s*\\**\\s*(?<tj>\\d{3,4}).*?Establecimiento:\\s*(?<c>.+?)\\.\\s*Fecha:\\s*(?<f>\\d{2}/\\d{2}/\\d{4})",
 "TRANSF": "transferencia de tu cuenta terminaci[oó]n\\s*\\**\\s*(?<origen>\\d+)\\s+a la cuenta terminaci[oó]n\\s*\\**\\s*(?<dest>\\d+)(?:\\s+en\\s+(?<banco>.+?))?\\s*\\.\\s*Detalles?.*?Importe:\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*MX[NP]?.*?Fecha:\\s*(?<f>\\d{2}/\\d{2}/\\d{4})(?:\\s*Hora:\\s*(?<h>\\d{1,2}:\\d{2}))?(?:.*?Referencia:\\s*(?<ref>\\S+))?",
 "TRANSF_CONCEPTO": "Concepto(?: de pago)?:\\s*(.+?)\\s+(?:Referencia|Clave|¿No|Fecha)",
 "DEPOSITO": "abono por\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*MX[NP]?\\s*a tu cuenta terminaci[oó]n\\s*\\**\\s*(?<cuenta>\\d+).*?Fecha:\\s*(?<f>\\d{2}/\\d{2}/\\d{4})(?:\\s*Hora:\\s*(?<h>\\d{1,2}:\\d{2}))?",
 "DEP_BANCO": "Banco emisor:\\s*(.+?)\\s+(?:Cuenta origen|Clave|Concepto)",
 "DEP_ORIGEN": "Cuenta origen:\\s*(\\d+)",
 "DEP_ORDENANTE": "(?:Ordenante|Nombre del ordenante|Remitente):\\s*(.+?)\\s+(?:Cuenta|Banco|Clave|Concepto)",
 "DEP_CONCEPTO": "Concepto de pago:\\s*(.+?)\\s+El dep[oó]sito",
 "RETIRO": "el\\s+(?<f>\\d{2}/\\d{2}/\\d{4})\\s+a las\\s+(?<h>\\d{1,2}:\\d{2})\\s*hrs\\.?\\s*se realiz[oó] un retiro de efectivo.*?cantidad de\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?).*?cuenta terminaci[oó]n\\s*(?<cuenta>\\d+)",
 "TRANSF2": "realizar una transferencia,?\\s*de su cuenta terminaci[oó]n\\s*\\**\\s*(?<origen>\\d+)\\s*,?\\s*a (?:la|su) [^$]{0,40}?terminaci[oó]n\\s*\\**\\s*(?<dest>\\d+)\\s*,?(?:\\s*(?:en|de)\\s+(?<banco>[^$]+?))?\\s*,?\\s*por un importe de\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)[^/]{0,20}?\\s*,?\\s*el\\s+(?<f>\\d{1,2}/[\\p{L}\\p{N}_]{2,10}/\\d{2,4})\\s+a las\\s+(?<h>\\d{1,2}:\\d{2})(?:.{0,30}?referencia\\s*(?<ref>\\d+))?",
 "DOMI": "el\\s+(?<f>\\d{2}/\\d{2}/\\d{4})\\s+se realiz[oó] con [eé]xito el cobro de su domiciliaci[oó]n del servicio\\s+(?<c>.+?)\\s+con cargo a.{0,60}?terminaci[oó]n\\s*\\**\\s*(?<tj>\\d{3,4})\\s*,?\\s*por un monto de\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)",
 "PAGO": "realizar el pago de\\s+(?<c>.+?)\\s*,\\s*con cargo a su cuenta.{0,30}?terminaci[oó]n\\s*\\**\\s*(?<tj>\\d{3,4})\\s*,?\\s*por un (?:importe|monto) de\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*,?\\s*el\\s+(?<f>\\d{1,2}/[\\p{L}\\p{N}_]{2,10}/\\d{2,4})\\s+a las\\s+(?<h>\\d{1,2}:\\d{2})",
 "RETIRO2": "retiro de efectivo(?: sin tarjeta)? de tu (?:cuenta|tarjeta) terminaci[oó]n\\s*\\**\\s*(?<cuenta>\\d{3,4})\\s*,?\\s*por un monto de\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?).*?Fecha:\\s*(?<f>\\d{2}/\\d{2}/\\d{2,4})\\s*Hora:\\s*(?<h>\\d{1,2}:\\d{2})",
 "UNIQUE": "se autoriz[oó] una compra en\\s+(?<c>.+?)\\s+por un monto de\\s*\\$[\\s$]*(?<m>[\\d,]+(?:\\.\\d{1,2})?)\\s*(?<mon>MXN|M\\.N\\.|USD|EUR)?",
 "UNIQUE_TJ": "terminaci[oó]n:?\\s*\\**\\s*(\\d{4})",
 "CASHBACK": "(?:darte|recibir[aá]?s?|ganar[aá]s|ganaste|obtendr[aá]s|obtener|acumular[aá]s|acumulaste|generar[aá]s?)\\s+(?:hasta\\s+)?\\$+\\s*(?<cb>[\\d,]*\\.?\\d+)\\s*(?:MXN|M\\.?N\\.?|pesos)?\\s*(?:de|en)\\s+cash ?back",
 "G_OPERATIVO": "@(?:operaciones|notificaciones)\\.santander\\.com(?:\\.mx)?(?![a-z0-9_.-])",
 "G_BANCO": "@(?:[a-z0-9-]+\\.)*santander\\.com(?:\\.mx)?(?![a-z0-9_.-])",
 "G_NO": "no se pudo|no pudo|fallid[oa]|rechazad[oa]|declinad[oa]|no fue posible|no fue autorizad|referencia de retiro|cancelaci[oó]n de|monto autorizado|para pagar su tarjeta|tarjeta de cr[eé]dito propias|pago vencido|l[ií]mite para las operaciones|dar de (?:alta|baja)|alta de cuenta",
 "G_PASO": "se (?:ha )?(?:realiz|autoriz|registr|efectu|carg|cobr|retir|proces)(?:[oó]|ado)|realizaste|compraste|pagaste|transferiste|retiraste|enviaste|recibiste|autorizamos|recibimos su solicitud para realizar|hiciste|usaste|esta compra|total pagado|te deposit|(?:compra|cargo|pago|retiro|transferencia|abono|dep[oó]sito|operaci[oó]n)\\s+(?:realizad|registrad|autorizad|exitos|aprobad|recibid|por\\s*\\$)",
 "G_MONTO": "(?:\\$[\\s$]*|(?<![\\d,.$])(?=[\\d,]+\\.\\d{2}\\s*(?:MXN|MXP|pesos|M\\.N\\.))|(?:monto|importe|cantidad|total)(?:\\s+(?:de|del|la|tu|operaci[oó]n|compra|cargo|pago|pagado|cargado))*\\s*:?\\s*(?=[\\d,]+\\.\\d{2}(?!\\d)))(?<m>[\\d,]+(?:\\.\\d{1,2})?)",
 "G_NO_DER": "^\\s*(?:MXN|MXP|M\\.?N\\.?|pesos)?\\s*(?:MXN)?\\s*(?:de|en|como)\\s+(?:tu\\s+)?(?:cash ?back|bonificaci|descuento|recompensa|regalo|puntos|unique|saldo|l[ií]mite|comisi)",
 "G_NO_IZQ": "(?:hasta|m[aá]xim[oa]|m[ií]nim[oa]|l[ií]mite|saldo|disponible|comisi[oó]n|iva|anualidad|bonificaci[oó]n|recompensa|ganar[aá]s|ganaste|puntos|mensualidad)[^$.:]{0,22}:?\\s*$|cash ?back\\s*(?:de|por|:|es)*\\s*$",
 "G_SI_IZQ": "(?:monto|importe|cantidad|total|valor)(?:\\s+(?:de|del|la|tu|su|compra|cargo|operaci[oó]n|pago|total|pagado|cargado))*\\s*:?\\s*$|(?:compra|cargo|abono|retiro|pago|transferencia)\\s+por\\s*$",
 "G_FECHA": "(\\d{1,2})\\s?[/.-]\\s?(\\d{1,2}|[a-z]{3,10})\\.?\\s?[/.-]\\s?(\\d{4}|\\d{2})(?!\\d)",
 "G_FECHA_ISO": "(20\\d{2})-(\\d{2})-(\\d{2})",
 "G_FECHA_TXT": "(\\d{1,2}) (?:de )?([a-z]{3,10}|\\d{2})\\.?,? (?:de |del )?(20\\d{2})",
 "G_HORA": "(\\d{1,2}):(\\d{2})(?::\\d{2})?\\s*([ap]\\.?\\s?m)?",
 "G_TJ": "(?:terminaci[oó]n|termina(?:da)? en|(?:cuenta|tarjeta)(?: santander)?)\\s*:?\\s*[*•xX.\\s-]*(\\d{3,4})(?!\\d|[/:.,]\\d)|[*•]{2,}\\s?(\\d{3,4})(?!\\d)",
 "G_COM": "(?:comercio|establecimiento|tienda|negocio|lugar|domiciliaci[oó]n del servicio)\\s*:?\\s+(.{2,60}?)\\s*(?=,\\s|(?<=[^\\s.]{3})\\.\\s|\\s(?:el (?=\\d)|(?:con|por|fecha|monto|importe|hora|tarjeta|terminaci[oó]n|referencia|folio|cada|a las|detalle|autorizaci[oó]n|cuenta|d[ií]a|folio)[\\s:])|\\$|$)",
 "G_COM2": "(?:compra|cargo|pago|consumo)(?:\\s+por\\s+\\$?[\\s$]*[\\d,.]+\\s*(?:MXN|MXP|pesos|M\\.N\\.)?)?\\s+(?:en|a)\\s+(?!meses|tu |su |el comercio)(.{2,60}?)\\s*(?=,\\s|(?<=[^\\s.]{3})\\.\\s|\\s(?:el (?=\\d)|(?:con|por|fecha|monto|importe)[\\s:])|\\$|$)",
 "G_COM3": "^\\s*(?:MXN|MXP|M\\.N\\.|pesos)?\\s*([^$]{3,45}?)\\s*$",
 "G_BANCO_DEST": "^\\s*(?:en|de|del banco|banco:?)\\s+\\(?([^$.,)]{2,30}?)\\)?\\s*(?=\\.|,|por|detalle|importe|monto|$)",
 "G_BANCO_ORI": "(?:banco (?:emisor|origen|ordenante)|ordenante|remitente)\\s*:?\\s+(.{2,30}?)\\s+(?=cuenta|clave|concepto|referencia|banco|fecha)",
 "G_CTA_ORI": "cuenta (?:origen|ordenante|emisora)\\s*:?\\s*[*•]*\\d*?(\\d{4})(?!\\d)",
 "G_ABONO": "recibiste|abono|te (?:deposit|transfiri)|dep[oó]sito",
 "G_RETIRO": "retiro|retiraste",
 "G_TRANSF": "transferencia|transferiste|spei|enviaste",
 "G_COMPRA": "compra|cargo|cobro|consumo|domiciliaci",
 "GASOLINA": "GASOL|(?<!ZETA )\\bGAS(?:\\s+(?!NATURAL|LP\\b|BIENESTAR)|$)|OXXO\\s?GAS|PEMEX|\\bPMX\\b|\\bFGS\\b|PETRO\\s?7|PETRUM|\\bSHELL\\b|\\bMOBIL\\b|\\bBP\\b|HIDROSINA|REPSOL|\\bG500\\b|COMBUSTIB|GAMERGAS|TEGAS\\b|\\bES\\s+[A-Z]+\\s+\\d+$|ESTACION(?:ES)?\\s+(?:DE\\s+SERV|SAN\\b|TLACOTE)|\\bEST\\s+SOL\\b|SERVICIO\\s+PONIENTE|\\bSERV\\s+(?:ORDAZ|SATELITE|SUJUXI|QUINTANA)|COSTCO\\s+GAS"
};

export const ASUNTOS: string[] = ["Pago/Compra", "Tu compra ha sido registrada", "Autorización por encima del límite", "Confirmación de transferencia", "Has recibido un depósito", "RETIRO SIN TARJETA EN ATM", "Notificación Transferencia", "Notificacion por cargo exitoso", "retiro de efectivo", "Pago de Impuestos", "Pago de servicio", "acaba de generar Unique Points", "Notificacion de cargos a su tarjeta"];

export const REGLAS: [string, string][] = [
 [
  "^AJUSTE\\s+DE\\s+(?:INTERES|IMPUESTO)|\\bINTERES(?:ES)?\\s+(?:E\\s+IVA|ORDINARI|MORATORI|DEL?\\s+PER)|^COMISI[OÓ]N(?!\\s+(?:FED|EST|DE\\s+AGUA|MUN))|\\bANUALIDAD\\b|^IVA\\s+(?:DE\\s+)?(?:INTERES|COMISI)",
  "servicios"
 ],
 [
  "NOVIBET|OPERADORAENTREUER|PLAYDOIT|CALIENTE|CODERE|BETCRIS|BET365|STRENDUS|WINPOT|BETWAY|1XBET|CASINO|YAJUEGO|JUEGAENLINEA",
  "apuestas"
 ],
 [
  "SPEI|TRANSFERENCIA|TRASPASO|PAGO\\s+INTERBANCARIO|CODI\\b",
  "transferencias"
 ],
 [
  "AIRBNB|BOOKING|EXPEDIA|HOTEL|HOSTAL|MARRIOTT|HILTON|FIESTA\\s+(?:AMERICANA|INN)|CITY\\s+EXPRESS|ONE\\s+HOTEL",
  "viajes"
 ],
 [
  "AIRWAYS|AIRLINES|AEROMEXICO|VOLARIS|VIVA\\s*AEROBUS|VIVAAEROBUS|AMERICAN\\s+AIR|UNITED\\s+AIR|DELTA\\s+AIR|AEROPUERTO",
  "viajes"
 ],
 [
  "NETFLIX|PRIME\\s+VIDEO|AMAZON\\s+PRIME|DISNEY|HBO|\\bMAX\\b|APPLE\\.COM|APPLE\\s+TV|ITUNES|PARAMOUNT|CRUNCHYROLL|BLIM\\b|VIX\\b",
  "suscripciones"
 ],
 [
  "SPOTIFY|DEEZER|APPLE\\s+MUSIC|YOUTUBE|GOOGLE\\s*\\*|AMAZON\\s+MUSIC",
  "suscripciones"
 ],
 [
  "CLAUDE\\.AI|ANTHROPIC|OPENAI|CHATGPT|COPILOT|GITHUB|CLOUDFLARE|MICROSOFT|ADOBE|CANVA|DROPBOX|ICLOUD",
  "suscripciones"
 ],
 [
  "TOTAL\\s*PASS|OVHCLOUD|PIMEYES|\\bGYM\\b|GIMNASIO|SMART\\s*FIT|SPORT\\s*CITY|EQUINOX|ENERGY\\s+FITNESS|ANYTIME\\s+FIT|EMGMFIT|CROSSFIT|YOGA|PILATES",
  "suscripciones"
 ],
 [
  "\\bREST\\b|RESTAURAN|BISTRO|BRASSERIE|CANTINA|MARISQUERIA|CEVICHERIA|TAQUER|TAQUIZA|BIRRIERIA|POZOLERIA",
  "comida"
 ],
 [
  "\\bBAR\\b|\\bANTRO\\b|LOUNGE|NIGHTCLUB|FAUNO|AZIA\\b|POOLHOUSE|CANDYLES|MOJITOS|LUANNA|PUERTA\\s*VERONA|RAKATA|TEMPO\\s+CLUB",
  "comida"
 ],
 [
  "STARBUCKS|CAFE\\b|CAFETERIA|COFFEE|CIELITO\\s+QUERIDO|PUNTA\\s+DEL\\s+CIELO|TIM\\s+HORTONS",
  "comida"
 ],
 [
  "VIPS\\b|TOKS\\b|SANBORNS|APPLEBEE|CHILIS\\b|FRIDAYS\\b|CALIFORNIA\\s+PIZZA|OUTBACK|ITALIANNIS|WINGS|ALITAS",
  "comida"
 ],
 [
  "MCDONALD|MC\\s*DONALDS|BURGER\\s*KING|BURGUER|WENDY|SUBWAY\\b|CARL.?S\\s+JR|JACK\\s+IN|SUPERBUR|BURGER",
  "comida"
 ],
 [
  "DOMINOS|PIZZA|LITTLE\\s*CAESARS|PAPA\\s*JOHNS|COPIZZA|CINCO\\s+REBANADAS|KFC\\b|POLLO\\s*LOCO|CHURCH.?S",
  "comida"
 ],
 [
  "SUSHI|ITTO|\\bDQ\\b|DAIRY\\s+QUEEN|NIEVE|HELADO|PALETERIA|PALETAS|FASTFOOD|FAST\\s+FOOD|ASTURIANO|BENDITAS|QUACK",
  "comida"
 ],
 [
  "UBER\\s*EATS|RAPPI|DIDI\\s*FOOD|DOORDASH|SIN\\s+DELANTAL|APP\\s+FOODS",
  "comida"
 ],
 [
  "MEZONTLE|BUNKA|CABARET|CERVEC|TRAGUITO|CULPABLE|MACA\\s+DE\\s+NOCHE|CASA\\s+CANTO|BARBACOA|TACOS|MARISQUE|COMAL\\b|CHOCOLATERIA",
  "comida"
 ],
 [
  "PALETER|NAHUALA|LOBOROJO|LOSROJOS|BURRERKI|SENSHI|COREANA|CASA\\s+SOLEDAD|EL\\s+OSO|ANTOJO|MONKEY\\s+PAPAS|BOKOBA|ZIRACCO",
  "comida"
 ],
 [
  "OXXO(?!\\s*GAS)|SEVEN\\s*ELEVEN|7[-\\s]?ELEVEN|CIRCLE\\s*K|EXTRA\\b|KIOSKO|SUPER\\s*Q\\b|SUPER\\s*CITY",
  "super"
 ],
 [
  "WAL\\s*MART|BODEGA\\s*AURRERA|SUPERAMA|SAM.?S|COSTCO|CHEDRAUI|SORIANA|LA\\s+COMER|CITY\\s+MARKET|HEB\\b|FRESKO",
  "super"
 ],
 [
  "CASA\\s+LEY|MERZA\\b|ALSUPER|SMART\\b|\\bSUP\\b|SUPERMERCADO|ABARR|MISC\\b|MISCELANEA|MINISUPER|MI\\s+SUPER|TIENDA\\s+DE\\s+LA\\s+ESQ",
  "super"
 ],
 [
  "MERCADO\\b(?!\\s*LIBRE|\\s*PAGO)|TIANGUIS|PANADERI|PASTELERIA|DULCERIA|FRUTAS|CARNICERIA|CARNES\\b|POLLERIA|TORTILLER|CREM\\b|CREMERIA|ABASO|ABASTO",
  "super"
 ],
 [
  "\\bUBER\\b|\\bDIDI\\b|CABIFY|INDRIVER|\\bTAXI\\b|BEAT\\b",
  "transporte"
 ],
 [
  "GASOL|\\bGAS\\s+(?!NATURAL|LP\\b)\\w+|SERVICIO\\s+(?:FGS|PONIENTE)|ESTACION\\s+DE\\s+SERVICIO|WAX\\b|AUTOLAVADO|CAR\\s*WASH",
  "transporte"
 ],
 [
  "PEMEX|GASOLIN|PETRO\\s*7|SHELL\\b|\\bBP\\b|HIDROSINA|OXXO\\s+GAS|G500|MOBIL\\b|ARCO\\b|REPSOL|TOTAL\\s+ENERGIES",
  "transporte"
 ],
 [
  "AUTOPISTA|CASETA|VIAPASS|TELEVIA|PASE\\b|IAVE\\b|CAPUFE|PLAZA\\s+DE\\s+COBRO",
  "transporte"
 ],
 [
  "MUEVE\\s+CIUDAD|FLECHA\\s+AMARILLA|METRO\\b|METROBUS|SUBURBANO|QROBUS|ADO\\b|ETN\\b|ESTRELLA\\s+BLANCA|PRIMERA\\s+PLUS|OMNIBUS|FUTURA\\b",
  "transporte"
 ],
 [
  "PARQUIMETRO|ESTACIONAMIENTO|PARKING|PARCO|VALET|AUTOPARQUE|PARK\\b",
  "transporte"
 ],
 [
  "APP\\s+TICKETS|EVENTOS\\b|HOLIDANCE|G2A|CINEPOLIS|CINEMEX|\\bCINE\\b|TICKETMASTER|SUPERBOLETOS|BOLETIA|EVENTBRITE|ETICKET|FUNTICKET|TEATRO|CONCIERTO",
  "entretenimiento"
 ],
 [
  "STEAM|PLAYSTATION|XBOX|NINTENDO|EPIC\\s+GAMES|RIOT|BLIZZARD|BOLICHE|BOWLING|KINGPIN|ESCAPE|SIX\\s+FLAGS|MUSEO|ZOO",
  "entretenimiento"
 ],
 [
  "FAR\\s+GUAD|PROSONRISAS|FARM|SIMILARES|DEL\\s+AHORRO|F\\s+AHORRO|BENAVIDES|SAN\\s+PABLO|GENERICOS|HOSPITAL|CLINICA|SANATORIO|MEDIC",
  "salud"
 ],
 [
  "LABORATORIO|CHOPO|SALUD\\s+DIGNA|OPTICA|DEVLYN|DENTAL|DENTISTA|ODONTOLOG|PSICOLOG|NUTRIOLOG|FISIOTERAPIA|\\bDR\\.?\\s",
  "salud"
 ],
 [
  "CFE\\b|TELMEX|INFINITUM|MEGACABLE|TOTALPLAY|IZZI\\b|AXTEL|TELCEL|AT&?T|MOVISTAR|BAIT\\b|UNEFON|SKY\\b",
  "servicios"
 ],
 [
  "GAS\\s+NATURAL|NATURGAS|ZETA\\s+GAS|GAS\\s+LP|AGUA\\b|CEA\\b|SEGURO|ALLIANZ|AXA\\b|METLIFE|GNP|MAPFRE|QUALITAS|HDI\\b",
  "servicios"
 ],
 [
  "PODER\\s+EJECUTIVO|GOBIERNO|TESORERIA|INMOBILIARIA|ARRENDA|CONDOMINIO|MANTENIMIENTO|UNIVERSIDAD|COLEGIO|INSTITUTO|TECNOLOGICO|ESCUELA|COLEGIATURA",
  "servicios"
 ],
 [
  "LAUNDRY|LAVANDERIA|TINTORERIA|PELUQUERIA|BARBER|ESTETICA|SPA\\b",
  "servicios"
 ],
 [
  "AMAZON|MERCADO\\s*LIBRE|MERCADOLIBRE|LIVERPOOL|PALACIO\\s+DE\\s+HIERRO|SEARS|SUBURBIA|COPPEL|ELEKTRA|SHEIN|TEMU|ALIEXPRESS",
  "compras"
 ],
 [
  "ZARA\\b|H&?M\\b|BERSHKA|PULL&?BEAR|STRADIVARIUS|MANGO\\b|NIKE|ADIDAS|PUMA\\b|INNOVASPORT|MARTI\\b|FLEXI|ANDREA\\b|CUIDADO\\s+CON\\s+EL\\s+PERRO",
  "compras"
 ],
 [
  "HOME\\s+DEPOT|IKEA|SODIMAC|FERRET|MACSTORE|IFIX|APPLE\\s+STORE|ISTORE|MIXUP|BEST\\s+BUY|STEREN|OFFICE\\s+DEPOT|OFFICEMAX|GANDHI|SANBORN",
  "compras"
 ],
 [
  "OVG\\s+EDC|MASCOTA|MINISO|TIKTOK|PAYPAL|FLORERIA|PERFUME|AUTOZONE|REFACC|GLOBOS|BALAUSTRADA|CASHI",
  "compras"
 ]
];
