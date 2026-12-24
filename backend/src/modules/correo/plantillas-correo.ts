import type { Correo } from './mail-sender';

interface Destinatario {
  id: number;
  email: string;
  nombres: string;
}

const escapar = (texto: string) =>
  texto.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

function html(parrafos: string[], enlace: string, boton: string): string {
  const cuerpo = parrafos.map((p) => `<p>${escapar(p)}</p>`).join('');
  enlace = escapar(enlace);
  return `<div style="font-family:Arial,sans-serif;max-width:560px">${cuerpo}<p><a href="${enlace}" style="display:inline-block;padding:10px 18px;background:#1f4e79;color:#fff;text-decoration:none;border-radius:6px">${boton}</a></p><p style="color:#666;font-size:12px">Si el botón no funciona, copiá este enlace en el navegador:<br>${enlace}</p><p style="color:#666;font-size:12px">Departamento de Docencia · Hospital Universitario Demo</p></div>`;
}

export function correoActivacion(destinatario: Destinatario, enlace: string, horasVigencia: number): Correo {
  const parrafos = [
    `Hola, ${destinatario.nombres}:`,
    'El Departamento de Docencia te dio de alta en el Sistema de Residencias y Fellowships.',
    `Para activar tu cuenta y definir tu contraseña, entrá al siguiente enlace. Vence en ${horasVigencia} horas y se puede usar una sola vez.`,
  ];
  return {
    usuarioId: destinatario.id,
    para: destinatario.email,
    asunto: 'Activá tu cuenta del Sistema de Residencias',
    texto: `${parrafos.join('\n\n')}\n\n${enlace}`,
    html: html(parrafos, enlace, 'Activar mi cuenta'),
    enlace,
  };
}

export function correoRecuperacion(
  destinatario: Destinatario,
  enlace: string,
  minutosVigencia: number,
): Correo {
  const parrafos = [
    `Hola, ${destinatario.nombres}:`,
    'Recibimos un pedido para restablecer tu contraseña del Sistema de Residencias y Fellowships.',
    `Entrá al siguiente enlace para elegir una nueva. Vence en ${minutosVigencia} minutos y se puede usar una sola vez. Si no lo pediste, ignorá este correo.`,
  ];
  return {
    usuarioId: destinatario.id,
    para: destinatario.email,
    asunto: 'Restablecé tu contraseña del Sistema de Residencias',
    texto: `${parrafos.join('\n\n')}\n\n${enlace}`,
    html: html(parrafos, enlace, 'Elegir nueva contraseña'),
    enlace,
  };
}

interface Recordatorio {
  asunto: string;
  parrafos: string[];
  boton: string;
}

/** Recordatorio de Docencia con un enlace a la pantalla donde tiene que hacer algo. */
export function correoRecordatorio(destinatario: Destinatario, enlace: string, r: Recordatorio): Correo {
  const parrafos = [`Hola, ${destinatario.nombres}:`, ...r.parrafos];
  return {
    usuarioId: destinatario.id,
    para: destinatario.email,
    asunto: r.asunto,
    texto: `${parrafos.join('\n\n')}\n\n${enlace}`,
    html: html(parrafos, enlace, r.boton),
    enlace,
  };
}
