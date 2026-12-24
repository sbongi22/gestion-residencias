# Guía de la demo

Recorrido sugerido para mostrar el sistema en unos 25 minutos. Cada paso indica con qué usuario entrar y qué mostrar. Todos los datos son ficticios.

## Antes de empezar

1. Dejar la base como nueva: `npm run db:reset` (o `npm run setup` la primera vez).
2. Levantar el sistema: `npm run dev` y abrir http://localhost:4200.
3. Tener a mano la **consola del backend** (ahí aparecen los correos de la demo).
4. Para cambiar de persona sin cerrar sesión, usar la barra amarilla de arriba ("Entrar como"). También sirve usar dos ventanas: una normal y otra de incógnito. Opcional: abrirlo también en el celular ([ver instalación local](docs/instalacion-local.md#abrir-la-aplicación-desde-un-celular)).

Contraseña de todos los usuarios: **`Demo2026!`**. El usuario es el número de documento. En la demo pública no hace falta: se entra eligiendo a la persona.

| Documento | Quién                                | Para qué se usa en la demo               |
| --------- | ------------------------------------ | ---------------------------------------- |
| 90000001  | Laura Méndez (admin)                 | Docencia                                 |
| 90000011  | Dr. Martín Sosa (docente)            | Clínica Médica                           |
| 90000013  | Dr. Ignacio Varela (docente)         | Oftalmología, matriz en borrador         |
| 90000012  | Dra. Paula Ríos (docente)            | Terapia Intensiva                        |
| 90000021  | Dr. Tomás Aguirre                    | Jefe de residentes de Clínica Médica     |
| 90000034  | Dr. Nicolás Herrera (residente)      | Clínica Médica R2, con cosas pendientes  |
| 90000035  | Dra. Valentina Fernández (residente) | Oftalmología R2                          |
| 90000032  | Dr. Federico Castro (residente)      | Terapia Intensiva R2                     |
| 90000036  | Dra. Martina Giménez (residente)     | Una residencia terminada y otra en curso |

## 1. Lo que ve Docencia al entrar (admin, 3 min)

Entrar como **90000001**.

- **Inicio:** una tarjeta por módulo. El círculo rojo de **Tablero de seguimiento** es la suma de todo lo pendiente.
- **Tablero de seguimiento:** arriba, los números del día (evaluaciones sin cargar y sin conformidad, registros a validar, fichas sin firmar, matrices sin validar). Abajo, el detalle **por programa** (con sus docentes) y **por docente**. Elegir un turno en el desplegable para ver solo ese turno; los fellowships aparecen como "No se evalúa en este turno".
- Mostrar que en Clínica Médica también cuentan los R1 de Cardiología: es su programa responsable.
- En **Por docente**, tocar "Recordar" al lado de los registros de Sosa: se abre **Avisos** con él solo tildado y se le manda el recordatorio (el correo aparece en la consola del backend).

## 2. Alta de un residente y activación de la cuenta (admin, 3 min)

- **Usuarios → Nuevo usuario:** cargar a alguien inventado con rol Residente, programa Clínica Médica y año R1. El tratamiento se sugiere solo (Dr./Dra. según el género; Lic. en Enfermería, Bq. en Bioquímica).
- Al guardar se envía el correo de activación: copiar el enlace de la **consola del backend** y abrirlo en la ventana de incógnito (o en el celular).
- Definir la contraseña e ingresar con el DNI: entra como residente.
- Mencionar **Importar CSV** (la nómina de Excel con vista previa fila por fila) y **Avisos** (recordatorios a residentes y a docentes, como máximo uno por día de cada tipo).

Para no esperar a que la persona nueva tenga historia, el resto del circuito se hace con Herrera.

## 3. Registro de procedimientos (residente → docente, 4 min)

1. Entrar como **90000034** (Herrera). **Registro de procedimientos → + Nuevo registro.** Elegir "Cirugías": aparece el campo Cirugía (campos condicionales). Probar una fecha futura: no la acepta. Guardar: queda **"A validar por docente"**.
2. Entrar como **90000011** (Sosa). **Validación de registros de procedimientos:** Herrera aparece con lo que le falta validar. Entrar, abrir el registro con **Ver** (se ve el paciente) y validarlo; también se pueden tildar varios y validar juntos.
3. Volver como Herrera: el registro figura **Validado**. Con el botón **PDF** (al lado de **Ver**) descarga el registro.

## 4. Evaluación de desempeño (docente → residente, 4 min)

1. Como **Sosa**: **Evaluaciones de desempeño.** Arriba dice cuántas faltan y por qué turno empezar. Elegir **Turno Noviembre 2026 - Residentes**, completar la de Herrera (el puntaje se suma en vivo), guardar borrador y después **Enviar evaluación**. Queda bloqueada para el docente y Herrera recibe un correo (consola del backend).
2. Como **Herrera**: **Evaluaciones de desempeño**, abrir la de noviembre, escribir la observación y dar la conformidad. Queda **cerrada** con fecha y hora, y ya puede descargarla en PDF.
3. Como **admin**: **Evaluaciones de desempeño**, buscar la de Herrera e imprimir el PDF (con fecha de envío y de conformidad al pie): queda marcada como **impresa**. Elegir el filtro **Sin imprimir** para ver las cerradas que faltan para el legajo e imprimirlas todas con "Imprimir las que faltan". Mostrar también **Registros de procedimientos → PDF** y la exportación a Excel (CSV, sin datos de pacientes).

## 5. Constancias y actividades académicas (residente, 2 min)

- Entrar como **90000036** (Giménez) → **Constancias**: generar la de Clínica Médica (terminada, "llevó a cabo") y la de Oncología Clínica (en curso, "se encuentra llevando a cabo"). Se descargan al instante, numeradas.
- **Actividades académicas → + Nueva actividad:** congresos, ateneos, cursos y clases, sin validación.
- Como admin, **Constancias → Configurar constancia**: texto con variables, firmante y vista previa.

## 6. Privilegios (docente → residente → Docencia, 5 min)

1. Como **Herrera** → **Mis privilegios**: lee su ficha de R2, tilda "Leí y acepto los privilegios asignados para mi año" y firma. Recién ahí puede descargar el PDF.
2. Como **90000013** (Varela) → **Privilegios**: la matriz de Oftalmología está en borrador. Revisarla (arriba está la referencia de autonomía) y **validarla**. En ese momento se genera la ficha de su residente.
3. Como **90000035** (Fernández) → **Mis privilegios**: ya tiene su ficha para firmar.
4. Como **admin** → **Privilegios → Terapia Intensiva → Corregir (versión nueva)**: cambiar un nivel y guardar. Como **90000012** (Ríos), validar la versión nueva. Como **90000032** (Castro), la ficha se actualizó y **conserva su firma**.
5. Como admin, en **Privilegios** bajar en un solo PDF todas las fichas firmadas de un programa (cada una con su numeración de páginas).

## 7. Ciclo lectivo (admin, 1 min)

**Ciclo lectivo:** el ciclo actual y las fechas del próximo (2027-2028). Explicar que ese día todos pasan de año solos, el "Próximo JR" (se marca en el detalle del usuario) asume como jefe de residentes y se generan las fichas del año. Mostrar **Egresar residentes** para egresar a varios juntos.

> No poner como inicio del próximo ciclo una fecha de hoy o anterior: el sistema lo aplicaría en ese momento.

## 8. Cierre (admin, 2 min)

- Volver al **Tablero de seguimiento:** los números bajaron con lo que se hizo.
- Cerrar con el celular: inicio, tablero y carga de un registro se adaptan a la pantalla.

## Si algo sale distinto

- **No llega el correo:** en la demo no se envían correos; están en la consola del backend.
- **"Demasiados intentos":** el login se bloquea unos minutos después de muchos intentos seguidos; reiniciar `npm run dev` lo libera.
- **Volver a empezar:** `npm run db:reset` deja la base como al principio.
