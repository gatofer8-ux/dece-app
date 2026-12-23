// Genera templates/ACTA_CORRESPONSABILIDAD_TEMPLATE.docx CALCANDO el formato original
// (ACTAS_DE_COMPROMISO_CORRESPONSABILIDAD_CON_REPRESENTANTES_LEGALES.docx): se conserva su
// document.xml (fuentes, márgenes, tabulaciones y bloque de firmas) y solo se cambian los espacios
// punteados por marcadores {…} de docxtemplater.
const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');

const srcPath = path.join(__dirname, '..', 'templates', 'ACTAS_DE_COMPROMISO_CORRESPONSABILIDAD_CON_REPRESENTANTES_LEGALES.docx');
const destPath = path.join(__dirname, '..', 'templates', 'ACTA_CORRESPONSABILIDAD_TEMPLATE.docx');

if (!fs.existsSync(srcPath)) {
  console.error('No se encontró el archivo original en:', srcPath);
  process.exit(1);
}

const zip = new PizZip(fs.readFileSync(srcPath));
let docXml = zip.file('word/document.xml').asText();

const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const RUN = /<w:r[ >][\s\S]*?<\/w:r>/g;
const T = /<w:t(?: [^>]*)?>[^<]*<\/w:t>/g;
const textoDe = (run) => (run.match(T) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('');
/** Deja en la corrida un único <w:t> con `texto`, conservando su formato. */
function conTexto(run, texto) {
  let primero = true;
  return run.replace(T, () => {
    if (!primero) return '';
    primero = false;
    return `<w:t xml:space="preserve">${escapeXml(texto)}</w:t>`;
  });
}
const vaciar = (run) => run.replace(T, '');
const soloPuntos = (t) => /^[\s.…,]+$/.test(t);

const parrafos = docXml.split(/(?=<w:p[ >])/);
const texto = (p) => (p.match(RUN) || []).map(textoDe).join('');

/** Pone todo el texto del párrafo en su primera corrida con texto (con su formato) y vacía las demás. */
function reemplazarParrafo(p, nuevo) {
  let primero = true;
  return p.replace(RUN, (run) => {
    if (!/<w:t[ >]/.test(run)) return run;
    if (primero) {
      primero = false;
      return conTexto(run, nuevo);
    }
    return vaciar(run);
  });
}

/** En la corrida que contiene `etiqueta` pone `etiqueta valor` y vacía las corridas de puntos que la siguen. */
function llenarCampo(p, etiqueta, valor) {
  let estado = 0; // 0: antes de la etiqueta; 1: tras ella, quitando puntos; 2: terminado
  return p.replace(RUN, (run) => {
    const t = textoDe(run);
    if (estado === 0 && t.includes(etiqueta)) {
      estado = 1;
      return conTexto(run, t.slice(0, t.indexOf(etiqueta)) + etiqueta + ' ' + valor);
    }
    if (estado === 1 && t && soloPuntos(t)) return vaciar(run);
    if (estado === 1 && t) estado = 2;
    return run;
  });
}

let enAcuerdos = false;
let acuerdosPuestos = false;
const salida = [];
for (const p of parrafos) {
  const t = texto(p);
  const anterior = texto(salida[salida.length - 1] || '');
  if (t.startsWith('En Ambato a los')) {
    salida.push(
      reemplazarParrafo(
        p,
        'En {ciudad} a los: {dia} días del mes de {mes} de 20{anio_2_digitos} siendo las: {hora} H, Yo {nombre_representante_legal} Con CI {cedula_representante_legal} en calidad de representante legal del/la estudiante {nombre_estudiante} que cursa el {curso} Jornada M ( {jornada_m} ) V ( {jornada_v} ) en presencia del/la profesional del Departamento de Consejería estudiantil. Mediante presente documento hago constar que conozco:'
      )
    );
    continue;
  }
  if (t && soloPuntos(t) && anterior.startsWith('Dificultad detectada')) {
    salida.push(reemplazarParrafo(p, '{dificultad_detectada}'));
    continue;
  }
  if (t.startsWith('Para ello se llega')) enAcuerdos = true;
  else if (enAcuerdos && t && soloPuntos(t)) {
    if (!acuerdosPuestos) {
      acuerdosPuestos = true;
      salida.push(reemplazarParrafo(p, '{acuerdos_y_compromisos}'));
    }
    continue; // los demás renglones punteados de acuerdos se quitan
  } else if (enAcuerdos && t) enAcuerdos = false;

  if (t.includes('completos:')) {
    salida.push(llenarCampo(p, 'completos:', '{nombre_representante_legal}'));
    continue;
  }
  if (t.includes('Cédula:')) {
    salida.push(llenarCampo(p, 'Cédula:', '{cedula_representante_legal}'));
    continue;
  }
  if (t.includes('Teléfono:')) {
    salida.push(llenarCampo(p, 'Teléfono:', '{telefono_representante_legal}'));
    continue;
  }
  salida.push(p);
}
docXml = salida.join('');

for (const marca of ['{ciudad}', '{dificultad_detectada}', '{acuerdos_y_compromisos}', '{nombre_representante_legal}', '{cedula_representante_legal}', '{telefono_representante_legal}']) {
  if (!docXml.includes(marca)) {
    console.error('No se pudo ubicar en el formato original el campo', marca);
    process.exit(1);
  }
}

// En párrafos justificados Word estira las líneas que terminan en salto manual (los acuerdos van una por línea).
const settingsFile = zip.file('word/settings.xml');
if (settingsFile) {
  const settingsXml = settingsFile.asText();
  if (!settingsXml.includes('w:doNotExpandShiftReturn') && settingsXml.includes('<w:compat>')) {
    zip.file('word/settings.xml', settingsXml.replace('<w:compat>', '<w:compat><w:doNotExpandShiftReturn/>'));
  }
}

zip.file('word/document.xml', docXml);
fs.writeFileSync(destPath, zip.generate({ type: 'nodebuffer' }));
console.log('✅ Plantilla calcada del formato original en:', destPath);
