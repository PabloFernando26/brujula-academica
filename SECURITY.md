# Seguridad

Este proyecto funciona completamente en el navegador y no tiene servidor, cuentas ni telemetría. Los datos se guardan mediante `localStorage` en el dispositivo y se pueden exportar a JSON. No ingreses secretos, contraseñas ni datos sensibles en las entregas.

## Reportar una vulnerabilidad

Abre un reporte privado mediante **Security → Advisories → Report a vulnerability** en este repositorio. No publiques datos reales de estudiantes en un issue.

## Medidas implementadas

- Política de seguridad de contenido restringida a recursos locales.
- Texto ingresado por el usuario escapado antes de insertarlo en HTML.
- Validación estricta de respaldos importados, límite de tamaño y ausencia de ejecución dinámica.
- Dependencias JavaScript externas: ninguna.

Estas medidas no equivalen a una auditoría de seguridad. Los respaldos JSON y calendarios ICS son archivos sin cifrar; protégelos como cualquier otro documento personal.

