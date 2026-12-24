# ADR 0005 — Generación de PDF en el backend

- **Estado:** aceptada
- **Fecha:** 2026-11-25

## Contexto

El registro de procedimientos (y más adelante la evaluación, la constancia y la ficha de privilegios) tiene que imprimirse con un formato institucional fijo: logo, título, datos del residente y campos en un orden fijo. Las descargas tienen que funcionar desde el celular.

## Decisión

Los PDF se generan en el **backend** con **PDFKit**, detrás de una interfaz `ExportadorRegistros` (patrón _Strategy_) que también implementa la exportación CSV para Excel.

## Motivos

- **Mismo resultado en cualquier dispositivo:** imprimir desde el navegador depende del navegador y del celular; el PDF del servidor siempre sale igual.
- **Control de datos sensibles y auditoría en un solo lugar:** el servidor decide qué campos van (el paciente solo si corresponde) y registra cada impresión.
- **Sin navegador en el servidor:** PDFKit dibuja el documento directamente, sin instalar Chrome (descartado Puppeteer por peso y por la instalación en Windows).
- **Reutilizable:** las fases siguientes usan la misma librería para evaluaciones, constancias y privilegios.

## Consecuencias

- El diseño del PDF se arma en código (posiciones y fuentes), no en HTML/CSS. Para estos documentos, de formato simple y fijo, es suficiente.
- El frontend descarga el archivo con la sesión del usuario (petición con el token) y lo guarda con un enlace temporal, lo que funciona también en el celular.
