/**
 * Lee un CSV como texto. Excel en Windows guarda en "Windows-1252" salvo que se elija
 * "CSV UTF-8": se prueba UTF-8 y, si tiene bytes inválidos, se lee como Windows-1252.
 */
export async function leerArchivoComoTexto(archivo: File): Promise<string> {
  const bytes = await archivo.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Encabezados de la nómina (mismo orden), más la columna GÉNERO. */
export const ENCABEZADOS = [
  'ESPECIALIDAD',
  'CARGO',
  'APELLIDOS Y NOMBRES',
  'DNI',
  'MN',
  'PF',
  'CUIL',
  'FECHA DE NACIMIENTO',
  'CORREO ELECTRÓNICO',
  'TELÉFONO',
  'GÉNERO',
];

const EJEMPLOS = [
  [
    'Clínica Médica',
    'R1',
    'Perez, Juan Ignacio',
    '40111222',
    '',
    '',
    '',
    '01/02/1999',
    'juan.perez@ejemplo.com',
    '11 5555-0001',
    'M',
  ],
  [
    'Pediatría',
    'R3',
    'Mendez, Victoria',
    '38222333',
    '160123',
    '',
    '',
    '15/07/1996',
    'vmendez@ejemplo.com',
    '',
    'F',
  ],
  [
    'Nutrición',
    '1°',
    'Flores, Lucia Jazmin',
    '35444555',
    '150456',
    '',
    '',
    '03/03/1992',
    'lflores@ejemplo.com',
    '',
    'F',
  ],
];

/** Plantilla con separador ";" y BOM para que Excel en español la abra con tildes y columnas bien. */
export function descargarPlantilla(): void {
  const lineas = [ENCABEZADOS, ...EJEMPLOS].map((fila) => fila.join(';'));
  const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plantilla-nomina-residentes.csv';
  a.click();
  URL.revokeObjectURL(url);
}
