import { crc32 } from 'node:zlib';

// Libro mínimo de prueba. ZIP sin compresión, con un directorio central y celdas de texto.
export function libro(dos: boolean) {
  const partes: Buffer[] = [];
  const indice: Buffer[] = [];
  const xml = 'http://schemas.openxmlformats.org/';
  const rel = xml + 'officeDocument/2006/relationships';
  const ns = xml + 'spreadsheetml/2006/main';
  const hojas = dos ? ['Primera hoja', 'Segunda hoja'] : ['Plan'];
  let offset = 0;
  function agregar(ruta: string, contenido: string) {
    const nombre = Buffer.from(ruta);
    const datos = Buffer.from(contenido);
    const cabecera = Buffer.alloc(30);
    cabecera.writeUInt32LE(0x04034b50);
    cabecera.writeUInt16LE(20, 4);
    cabecera.writeUInt32LE(crc32(datos), 14);
    cabecera.writeUInt32LE(datos.length, 18);
    cabecera.writeUInt32LE(datos.length, 22);
    cabecera.writeUInt16LE(nombre.length, 26);
    const entrada = Buffer.alloc(46);
    entrada.writeUInt32LE(0x02014b50);
    entrada.writeUInt16LE(20, 4);
    cabecera.copy(entrada, 6, 4, 30);
    entrada.writeUInt32LE(offset, 42);
    indice.push(entrada, nombre);
    partes.push(cabecera, nombre, datos);
    offset += cabecera.length + nombre.length + datos.length;
  }
  const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  agregar('[Content_Types].xml', '<Types xmlns="' + xml + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + tipo + 'sheet.main+xml"/>' +
    hojas.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + tipo + 'worksheet+xml"/>').join('') + '</Types>');
  const relaciones = '<Relationships xmlns="' + xml + 'package/2006/relationships">';
  agregar('_rels/.rels', relaciones + '<Relationship Id="rId1" Type="' + rel + '/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  agregar('xl/workbook.xml', '<workbook xmlns="' + ns + '" xmlns:r="' + rel + '"><sheets>' +
    hojas.map((h, i) => '<sheet name="' + h + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>');
  agregar('xl/_rels/workbook.xml.rels', relaciones + hojas.map((_, i) =>
    '<Relationship Id="rId' + (i + 1) + '" Type="' + rel + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>');
  hojas.forEach((h, i) => {
    const filas = [['Día', 'Ciudad', 'Actividad', 'Notas'], ['2026-10-05', 'Cancún', 'Vuelo', 'celda-sintetica-77'],
      ['fin de semana', 'Cancún', 'Hotel', ''], ['2026-10-06', 'Isla Mujeres', h, '17.30']];
    agregar('xl/worksheets/sheet' + (i + 1) + '.xml', '<worksheet xmlns="' + ns + '"><sheetData>' + filas.map((fila, n) =>
      '<row r="' + (n + 1) + '">' + fila.map((s, j) => '<c r="' + String.fromCharCode(65 + j) + (n + 1) + '" t="inlineStr"><is><t>' + s + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>');
  });
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50);
  fin.writeUInt16LE(indice.length / 2, 8);
  fin.writeUInt16LE(indice.length / 2, 10);
  fin.writeUInt32LE(Buffer.concat(indice).length, 12);
  fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...partes, ...indice, fin]);
}
