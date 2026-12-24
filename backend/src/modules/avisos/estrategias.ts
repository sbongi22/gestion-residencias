import type { TipoAviso } from '../../generated/prisma/enums';
import type { MailSender } from '../correo/mail-sender';
import { correoRecordatorio } from '../correo/plantillas-correo';
import type { AvisosRepository, Candidato } from './avisos.repository';

/**
 * Patrón Strategy: cada tipo de aviso sabe a quién le corresponde y qué enviar.
 * El service no conoce los detalles; para sumar un tipo nuevo alcanza con otra estrategia.
 */
export interface EstrategiaAviso {
  readonly tipo: TipoAviso;
  readonly titulo: string;
  readonly destinatarios: 'RESIDENTES' | 'DOCENTES';
  candidatos(repositorio: AvisosRepository): Promise<Candidato[]>;
  enviar(candidato: Candidato): Promise<void>;
}

interface Activador {
  enviarActivacion(usuario: { id: number; email: string; nombres: string }): Promise<void>;
}

const destinatario = (c: Candidato) => ({ id: c.usuarioId, email: c.email, nombres: c.nombres });

/** Nunca ingresó: se le manda un enlace de activación nuevo. */
export class AvisoActivacion implements EstrategiaAviso {
  readonly tipo = 'ACTIVACION' as const;
  readonly titulo = 'Activar cuenta';
  readonly destinatarios = 'RESIDENTES' as const;

  constructor(private readonly activador: Activador) {}

  candidatos(repositorio: AvisosRepository) {
    return repositorio.pendientesDeActivacion();
  }

  enviar(c: Candidato) {
    return this.activador.enviarActivacion(destinatario(c));
  }
}

/** Tiene evaluaciones enviadas por el docente que esperan su conformidad. */
export class AvisoEvaluaciones implements EstrategiaAviso {
  readonly tipo = 'EVALUACIONES' as const;
  readonly titulo = 'Evaluaciones';
  readonly destinatarios = 'RESIDENTES' as const;

  constructor(
    private readonly mail: MailSender,
    private readonly urlFrontend: string,
  ) {}

  candidatos(repositorio: AvisosRepository) {
    return repositorio.conEvaluacionesSinConformidad();
  }

  enviar(c: Candidato) {
    return this.mail.enviar(
      correoRecordatorio(destinatario(c), `${this.urlFrontend}/evaluaciones`, {
        asunto: 'Tenés evaluaciones para dar conformidad',
        parrafos: [
          `Tu docente cargó una evaluación de desempeño y está esperando tu conformidad (${c.pendiente}).`,
          'Entrá al sistema, leé la evaluación y dejá tu observación para cerrarla.',
        ],
        boton: 'Ver mis evaluaciones',
      }),
    );
  }
}

/** Tiene la ficha de privilegios del año sin firmar. */
export class AvisoPrivilegios implements EstrategiaAviso {
  readonly tipo = 'PRIVILEGIOS' as const;
  readonly titulo = 'Privilegios';
  readonly destinatarios = 'RESIDENTES' as const;

  constructor(
    private readonly mail: MailSender,
    private readonly urlFrontend: string,
  ) {}

  candidatos(repositorio: AvisosRepository) {
    return repositorio.conFichaSinFirmar();
  }

  enviar(c: Candidato) {
    return this.mail.enviar(
      correoRecordatorio(destinatario(c), `${this.urlFrontend}/privilegios`, {
        asunto: 'Firmá tu ficha de privilegios',
        parrafos: [
          `Tenés pendiente la conformidad de tu ficha de privilegios (${c.pendiente}).`,
          'Entrá al sistema, revisá los niveles de autonomía asignados para tu año y firmá la ficha.',
        ],
        boton: 'Ver mis privilegios',
      }),
    );
  }
}

// ------------------------------------------------------------------ Avisos a docentes

/** Lo pendiente de un docente en sus programas, por tipo (salen del tablero de seguimiento). */
export interface PendientesDeDocente {
  docenteId: number;
  evaluaciones: { programa: string; cantidad: number }[];
  registros: { programa: string; cantidad: number }[];
  privilegios: string[];
}

export interface FuentePendientesDocentes {
  pendientesDocentes(): Promise<PendientesDeDocente[]>;
}

interface ConfigAvisoDocente {
  tipo: 'DOCENTE_EVALUACIONES' | 'DOCENTE_REGISTROS' | 'DOCENTE_PRIVILEGIOS';
  titulo: string;
  ruta: string;
  asunto: string;
  boton: string;
  /** Lo pendiente en texto (null si no tiene nada de este tipo). */
  pendiente(p: PendientesDeDocente): { texto: string; programas: string[] } | null;
  parrafos(pendiente: string): string[];
}

const enProgramas = (lista: { programa: string; cantidad: number }[], singular: string, plural: string) => {
  if (lista.length === 0) return null;
  const total = lista.reduce((s, x) => s + x.cantidad, 0);
  return {
    texto: `${total} ${total === 1 ? singular : plural}: ${lista.map((x) => `${x.programa} (${x.cantidad})`).join(', ')}`,
    programas: lista.map((x) => x.programa),
  };
};

const CONFIGS: ConfigAvisoDocente[] = [
  {
    tipo: 'DOCENTE_EVALUACIONES',
    titulo: 'Evaluaciones sin cargar',
    ruta: '/evaluaciones',
    asunto: 'Tenés evaluaciones de desempeño para cargar',
    boton: 'Ir a evaluaciones',
    pendiente: (p) => enProgramas(p.evaluaciones, 'evaluación sin cargar', 'evaluaciones sin cargar'),
    parrafos: (pendiente) => [
      `Hay evaluaciones de desempeño de tus residentes que todavía no se cargaron (${pendiente}).`,
      'Entrá al sistema, elegí el turno y completá las evaluaciones que faltan, de la más vieja a la más nueva.',
    ],
  },
  {
    tipo: 'DOCENTE_REGISTROS',
    titulo: 'Registros a validar',
    ruta: '/validacion',
    asunto: 'Tenés registros de procedimientos para validar',
    boton: 'Validar registros',
    pendiente: (p) => enProgramas(p.registros, 'registro a validar', 'registros a validar'),
    parrafos: (pendiente) => [
      `Tus residentes cargaron registros de procedimientos que esperan tu validación (${pendiente}).`,
      'Entrá al sistema, revisalos y validalos; podés validar varios a la vez.',
    ],
  },
  {
    tipo: 'DOCENTE_PRIVILEGIOS',
    titulo: 'Privilegios generales sin firmar',
    ruta: '/privilegios',
    asunto: 'Falta tu validación de los privilegios generales',
    boton: 'Ver privilegios',
    pendiente: (p) =>
      p.privilegios.length === 0
        ? null
        : { texto: `Privilegios generales de ${p.privilegios.join(', ')}`, programas: p.privilegios },
    parrafos: (pendiente) => [
      `Docencia cargó los privilegios generales y esperan tu validación (${pendiente}).`,
      'Entrá al sistema, revisá la matriz y validala. Si hay que corregir algo, pedíselo a Docencia antes de validar.',
    ],
  },
];

/** Recordatorio a docentes: un mismo mecanismo para los tres tipos, cambia qué cuenta como pendiente y el texto. */
export class AvisoDocente implements EstrategiaAviso {
  readonly destinatarios = 'DOCENTES' as const;
  readonly tipo: ConfigAvisoDocente['tipo'];
  readonly titulo: string;

  constructor(
    private readonly config: ConfigAvisoDocente,
    private readonly fuente: FuentePendientesDocentes,
    private readonly mail: MailSender,
    private readonly urlFrontend: string,
  ) {
    this.tipo = config.tipo;
    this.titulo = config.titulo;
  }

  async candidatos(repositorio: AvisosRepository): Promise<Candidato[]> {
    const conPendiente = new Map<number, { texto: string; programas: string[] }>();
    for (const p of await this.fuente.pendientesDocentes()) {
      const pendiente = this.config.pendiente(p);
      if (pendiente) conPendiente.set(p.docenteId, pendiente);
    }
    const docentes = await repositorio.docentesHabilitados([...conPendiente.keys()]);
    return docentes.map((d) => ({
      usuarioId: d.id,
      apellidos: d.apellidos,
      nombres: d.nombres,
      email: d.email,
      programa: null,
      programas: conPendiente.get(d.id)!.programas,
      pendiente: conPendiente.get(d.id)!.texto,
    }));
  }

  enviar(c: Candidato) {
    return this.mail.enviar(
      correoRecordatorio(destinatario(c), `${this.urlFrontend}${this.config.ruta}`, {
        asunto: this.config.asunto,
        parrafos: this.config.parrafos(c.pendiente),
        boton: this.config.boton,
      }),
    );
  }
}

/** Las tres estrategias de avisos a docentes. */
export function avisosADocentes(
  fuente: FuentePendientesDocentes,
  mail: MailSender,
  urlFrontend: string,
): EstrategiaAviso[] {
  return CONFIGS.map((c) => new AvisoDocente(c, fuente, mail, urlFrontend));
}
