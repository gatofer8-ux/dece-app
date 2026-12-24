// Controles fijos sobre textos redactados por la IA: plazos (fechas) y cargos que no constan en
// el contexto del caso. Los plazos inventados se quitan; los cargos solo se avisan, porque
// reemplazarlos cambiaría el sentido de la frase.

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const FECHA = new RegExp(
  String.raw`\b(\d{1,2})(?:/(\d{1,2})/(\d{4})|\s+de\s+(` + MESES.join("|") + String.raw`)(?:\s+(?:de|del)\s+(\d{4}))?)\b`,
  "gi"
);
const ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const dos = (n: string | number) => String(n).padStart(2, "0");

/** Fechas del texto como "dd/mm" y "dd/mm/aaaa" (para comparar aunque falte el año). */
function clavesDe(texto: string): Set<string> {
  const s = new Set<string>();
  for (const m of texto.matchAll(FECHA)) {
    const d = dos(m[1]);
    const mes = m[2] ? dos(m[2]) : dos(MESES.indexOf(m[4].toLowerCase()) + 1);
    const anio = m[3] || m[5];
    s.add(`${d}/${mes}`);
    if (anio) s.add(`${d}/${mes}/${anio}`);
  }
  // «25/11 y 02/12/2026»: día/mes sin año.
  for (const m of texto.matchAll(/\b(\d{1,2})\/(\d{1,2})\b(?!\/\d)/g)) s.add(`${dos(m[1])}/${dos(m[2])}`);
  for (const m of texto.matchAll(ISO)) {
    s.add(`${m[3]}/${m[2]}`);
    s.add(`${m[3]}/${m[2]}/${m[1]}`);
  }
  return s;
}

function claveDe(m: RegExpMatchArray): string {
  const d = dos(m[1]);
  const mes = m[2] ? dos(m[2]) : dos(MESES.indexOf(m[4].toLowerCase()) + 1);
  const anio = m[3] || m[5];
  return anio ? `${d}/${mes}/${anio}` : `${d}/${mes}`;
}

const PREFIJO_PLAZO = String.raw`(?:,\s*)?\b(?:antes\s+del?|hasta\s+el|a\s+m[aá]s\s+tardar\s+el|para\s+el|como\s+m[aá]ximo\s+el|m[aá]ximo\s+hasta\s+el|con\s+fecha\s+l[ií]mite\s+(?:el|del))\s+`;

/**
 * Quita los plazos con fechas que no constan en el contexto («antes del 31/12/2026», «hasta el
 * 15 de febrero de 2027»). Devuelve también las fechas no registradas que quedaron sin quitar.
 */
export function quitarPlazosInventados(texto: string, contexto: string): { texto: string; quitadas: string[]; sinRegistro: string[] } {
  const validas = clavesDe(contexto);
  const enContexto = (clave: string) => validas.has(clave) || validas.has(clave.slice(0, 5));
  const quitadas: string[] = [];
  const conPrefijo = new RegExp(PREFIJO_PLAZO + FECHA.source, "gi");
  let out = texto.replace(conPrefijo, (todo, ...g) => {
    const m = [todo, ...g] as unknown as RegExpMatchArray;
    const clave = claveDe(m);
    if (enContexto(clave)) return todo;
    quitadas.push(clave);
    return "";
  });
  out = out
    .replace(/[ \t]+([,.;:])/g, "$1")
    .replace(/,\s*,/g, ",")
    .replace(/[ \t]{2,}/g, " ");
  const sinRegistro = [...out.matchAll(FECHA)].map(claveDe).filter((c) => !enContexto(c));
  return { texto: out, quitadas, sinRegistro: [...new Set(sinRegistro)] };
}

/** Cargos o instancias que suelen inventarse; solo se avisan si no constan en el contexto. */
const CARGO = /\b(?:Coordinador(?:a)?|Coordinaci[oó]n|Comit[eé]|Equipo|Jef(?:e|a|atura)|Inspector(?:a)?|Inspecci[oó]n|Vicerrector(?:a)?|Subdirector(?:a)?|Trabajador(?:a)?\s+social|Psic[oó]log[oa]\s+cl[ií]nic[oa])(?:\s+(?:de\s+la|de\s+los|del|de)?\s*[A-ZÁÉÍÓÚ][\wáéíóúñ]+){0,3}/g;

export function cargosNoRegistrados(texto: string, contexto: string): string[] {
  const ctx = contexto.toLowerCase();
  // Una palabra sola («Equipo docente», «Inspector») es genérica: solo se avisan nombres de instancias.
  const encontrados = [...texto.matchAll(CARGO)].map((m) => m[0].trim()).filter((c) => /\s/.test(c) && !ctx.includes(c.toLowerCase()));
  return [...new Set(encontrados)];
}

/** Regla para el prompt de documentos que proponen recomendaciones o acciones. */
export const REGLA_SIN_INVENTAR =
  "NO INVENTES PLAZOS NI CARGOS: no pongas fechas límite (p. ej. «antes del …», «hasta el …») ni fechas que no consten en el contexto; usa expresiones sin fecha («durante el año lectivo», «de forma periódica», «cuando se presente»). Como responsables usa solo actores que existen en toda institución o que constan en el contexto: el DECE, el/la docente tutor/a, los docentes, la autoridad institucional y el representante legal. No crees cargos, comités ni equipos (p. ej. «Coordinador de Convivencia», «Equipo Pedagógico») que no aparezcan en el contexto.";

/** Aplica los controles y devuelve el texto limpio y un aviso para el profesional (si hace falta). */
/**
 * En frases que relatan hechos con fecha, quita «en situación de crisis» si el expediente no
 * habla de crisis (la IA reetiqueta así atenciones ya realizadas). Las recomendaciones sin fecha
 * («contención en situación de crisis, cuando se presente») no se tocan.
 */
export function quitarCrisisNoRegistrada(texto: string, contexto: string): { texto: string; quitadas: number } {
  if (/crisis/i.test(contexto)) return { texto, quitadas: 0 };
  let quitadas = 0;
  const conFecha = /\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b/;
  const out = texto
    .split(/(?<=[.;\n])/)
    .map((frase) => {
      if (!conFecha.test(frase)) return frase;
      return frase.replace(/,?\s*(?:en|ante(?:\s+una)?)\s+(?:(?:una\s+)?situaci[oó]n\s+de\s+)?crisis\b/gi, () => {
        quitadas++;
        return "";
      });
    })
    .join("");
  return { texto: out, quitadas };
}

/** Fechas ISO (aaaa-mm-dd) que la IA copia del contexto → dd/mm/aaaa, como en los formatos. */
export const fechasIsoADmy = (t: string) => t.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");

export function controlarInventos(texto: string, contexto: string): { texto: string; aviso?: string } {
  const crisis = quitarCrisisNoRegistrada(fechasIsoADmy(texto), contexto);
  const p = quitarPlazosInventados(crisis.texto, contexto);
  const cargos = cargosNoRegistrados(p.texto, contexto);
  const partes: string[] = [];
  if (crisis.quitadas) partes.push("Se quitó «en situación de crisis» de hechos que el expediente no describe así.");
  if (p.quitadas.length) partes.push(`Se quitaron plazos que no constan en el expediente (${p.quitadas.join(", ")}).`);
  if (p.sinRegistro.length) partes.push(`Revise estas fechas, que no constan en el expediente: ${p.sinRegistro.join(", ")}.`);
  if (cargos.length) partes.push(`Revise estos cargos o instancias, que no constan en el expediente: ${cargos.join(", ")}.`);
  return { texto: p.texto, aviso: partes.length ? partes.join(" ") : undefined };
}

/** Documentos cuya IA aplica estos controles y la regla del consentimiento (cierre y técnico situacional). */
export function esInformeControlado(etiqueta: string): boolean {
  return /cierre|informe\s+t[eé]cnico\s+situacional/i.test(etiqueta);
}
