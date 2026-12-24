import { leerArchivoComoTexto } from './archivo';

describe('leerArchivoComoTexto', () => {
  it('lee un CSV en UTF-8', async () => {
    const archivo = new File(
      [new TextEncoder().encode('ESPECIALIDAD;CARGO\nClínica Médica;R1')],
      'n.csv',
    );
    expect(await leerArchivoComoTexto(archivo)).toBe('ESPECIALIDAD;CARGO\nClínica Médica;R1');
  });

  it('lee un CSV guardado por Excel en Windows-1252 sin romper las tildes', async () => {
    // "Clínica Médica" en Windows-1252: í = 0xED, é = 0xE9
    const bytes = new Uint8Array([
      0x43, 0x6c, 0xed, 0x6e, 0x69, 0x63, 0x61, 0x20, 0x4d, 0xe9, 0x64, 0x69, 0x63, 0x61,
    ]);
    expect(await leerArchivoComoTexto(new File([bytes], 'n.csv'))).toBe('Clínica Médica');
  });
});
