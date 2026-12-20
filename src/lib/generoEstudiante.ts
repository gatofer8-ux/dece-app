/**
 * Concordancia de género del estudiante en los textos que redacta la IA.
 *
 * El nombre del estudiante se seudonimiza antes de salir hacia la IA («[estudiante]»), así que la IA
 * no puede deducir el género: hay que dárselo desde la ficha (students.gender) y, además, corregir de
 * forma conservadora lo que devuelva. El género por sí solo no identifica a nadie.
 */

export type Genero = "F" | "M";

/** Género de la ficha → F/M; null si no consta u «Otro / prefiere no decir». */
export function generoDe(gender: string | null | undefined): Genero | null {
  const g = (gender || "").trim().toUpperCase();
  if (/^(F|FEM|MUJER|NIÑA|NINA)/.test(g)) return "F";
  if (/^(M|MASC|HOMBRE|VAR[OÓ]N|NIÑO|NINO)/.test(g)) return "M";
  return null;
}

/** Marca que generateWithFallback reconoce en el prompt para aplicar la regla y la corrección. */
const MARCA = "GÉNERO DEL ESTUDIANTE SEGÚN LA FICHA:";
const MARCA_RE = /GÉNERO DEL ESTUDIANTE SEGÚN LA FICHA:\s*(FEMENINO|MASCULINO)/;

/** Línea para el contexto que se envía a la IA. Vacía si el género no consta. */
export function lineaGeneroEstudiante(gender: string | null | undefined): string {
  const g = generoDe(gender);
  if (!g) return "";
  return g === "F"
    ? `${MARCA} FEMENINO. Refiérete a ella SIEMPRE en femenino: «la estudiante», «de la estudiante», «a la estudiante», «la adolescente», «ella», «la niña», y concuerda en femenino los adjetivos y participios que se refieren a ella (atenta, tranquila, evaluada). Nunca «el estudiante», «él», «el alumno» ni «el/la estudiante».`
    : `${MARCA} MASCULINO. Refiérete a él SIEMPRE en masculino: «el estudiante», «del estudiante», «al estudiante», «el adolescente», «él», «el niño», y concuerda en masculino los adjetivos y participios que se refieren a él (atento, tranquilo, evaluado). Nunca «la estudiante», «ella», «la alumna» ni «el/la estudiante».`;
}

/** Género declarado en un prompt con lineaGeneroEstudiante(), si lo hay. */
export function generoEnTexto(texto: string | null | undefined): Genero | null {
  const m = MARCA_RE.exec(texto || "");
  return m ? (m[1] === "FEMENINO" ? "F" : "M") : null;
}

/** Instrucción de sistema que acompaña a la línea del contexto. */
export function reglaGeneroSistema(g: Genero): string {
  return g === "F"
    ? "CONCORDANCIA DE GÉNERO OBLIGATORIA: el estudiante del caso es MUJER (dato de la ficha). Todo artículo, pronombre, adjetivo y participio que se refiera a ella va en femenino. Revisa cada oración antes de responder."
    : "CONCORDANCIA DE GÉNERO OBLIGATORIA: el estudiante del caso es HOMBRE (dato de la ficha). Todo artículo, pronombre, adjetivo y participio que se refiera a él va en masculino. Revisa cada oración antes de responder.";
}

// Sustantivos de dos géneros: solo el artículo marca el género, así que corregirlo es seguro.
const NOMBRES = "estudiante|adolescente";
// Si el sustantivo va seguido de estas palabras, probablemente se habla de OTRO estudiante.
const OTRO = "agresor|agresora|implicad[oa]|involucrad[oa]|señalad[oa]|presunt[oa]|denunciad[oa]|compañer[oa]|mencionad[oa]";

function conservarMayuscula(original: string, nuevo: string): string {
  return original[0] === original[0].toUpperCase() ? nuevo[0].toUpperCase() + nuevo.slice(1) : nuevo;
}

/**
 * Corrige de forma conservadora la concordancia en un texto generado por la IA:
 * - artículos y contracciones delante de «estudiante» / «adolescente» (el/la, del/de la, al/a la);
 * - formas dobles delante del estudiante («el/la estudiante», «del/de la», «alumno/a») y «él/ella»;
 * - «alumno/alumna», «niño/niña» con artículo.
 * No toca plurales, pronombres sueltos ni frases que parecen hablar de otro estudiante.
 */
export function corregirGeneroEstudiante(texto: string, genero: Genero | null): string {
  if (!texto || !genero) return texto;
  const F = genero === "F";
  let t = texto;

  // Formas dobles solo delante del sustantivo que nombra al estudiante (no «el/la docente»).
  const SUJ = `(?=\\s+(?:${NOMBRES}|alumn[oa]|niñ[oa])\\b)`;
  t = t.replace(new RegExp(`\\b(el|El|la|La)\\s*/\\s*(el|la)${SUJ}`, "g"), (m, a) => conservarMayuscula(a, F ? "la" : "el"));
  t = t.replace(new RegExp(`\\b(del|Del|de la|De la)\\s*/\\s*(del|de la)${SUJ}`, "g"), (m, a) => conservarMayuscula(a, F ? "de la" : "del"));
  t = t.replace(new RegExp(`\\b(al|Al|a la|A la)\\s*/\\s*(al|a la)${SUJ}`, "g"), (m, a) => conservarMayuscula(a, F ? "a la" : "al"));
  t = t.replace(/\b(alumn|niñ)o\s*\/\s*a\b/g, (m, r) => r + (F ? "a" : "o"));
  t = t.replace(/(?<![\wÁÉÍÓÚáéíóúñÑ])(él|Él)\s*\/\s*(ella|Ella)\b/g, (m, a, b) => conservarMayuscula(a, (F ? b : a).toLowerCase()));
  t = t.replace(/\b(ella|Ella)\s*\/\s*(él|Él)(?![\wÁÉÍÓÚáéíóúñÑ])/g, (m, a, b) => conservarMayuscula(a, (F ? a : b).toLowerCase()));

  const otro = new RegExp(`^\\s+(?:${OTRO})\\b`, "i");
  const sustituir = (re: RegExp, nuevo: string) => {
    t = t.replace(re, (m: string, art: string, nombre: string, offset: number, todo: string) => {
      const despues = todo.slice(offset + m.length, offset + m.length + 30);
      if (otro.test(despues)) return m;
      return conservarMayuscula(art, nuevo) + " " + nombre;
    });
  };

  if (F) {
    sustituir(new RegExp(`\\b(el|El|EL)\\s+(${NOMBRES})\\b`, "g"), "la");
    sustituir(new RegExp(`\\b(del|Del|DEL)\\s+(${NOMBRES})\\b`, "g"), "de la");
    sustituir(new RegExp(`\\b(al|Al|AL)\\s+(${NOMBRES})\\b`, "g"), "a la");
    sustituir(new RegExp(`\\b(el|El)\\s+(alumno)\\b`, "g"), "la");
    t = t.replace(/\b(la|La) alumno\b/g, "$1 alumna").replace(/\b(la|La) niño\b/g, "$1 niña");
  } else {
    sustituir(new RegExp(`\\b(la|La|LA)\\s+(${NOMBRES})\\b`, "g"), "el");
    // «de la estudiante» → «del estudiante»; «a la estudiante» → «al estudiante».
    t = t.replace(new RegExp(`\\b(de|De) la (${NOMBRES})\\b(?!\\s+(?:${OTRO})\\b)`, "g"), (m, de, n) => conservarMayuscula(de, "del") + " " + n);
    t = t.replace(new RegExp(`\\b(a|A) la (${NOMBRES})\\b(?!\\s+(?:${OTRO})\\b)`, "g"), (m, a, n) => conservarMayuscula(a, "al") + " " + n);
    t = t.replace(/\b(el|El) alumna\b/g, "$1 alumno").replace(/\b(el|El) niña\b/g, "$1 niño");
  }
  // Tras corregir «la» → «el», deshace «de el» / «a el» que pudieran quedar.
  if (!F) t = t.replace(/\b(de|De) el (estudiante|adolescente)\b/g, (m, d, n) => conservarMayuscula(d, "del") + " " + n).replace(/\b(a|A) el (estudiante|adolescente)\b/g, (m, a, n) => conservarMayuscula(a, "al") + " " + n);
  return t;
}
