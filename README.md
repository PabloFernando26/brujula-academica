# Brújula Académica 🧭

**Una agenda académica local que convierte entregas en un plan de estudio explicable.** Diseñada para estudiantes que necesitan ver su semana, anticipar choques de horario y saber si el tiempo disponible alcanza para preparar sus evaluaciones.

[Abrir la aplicación](https://pablofernando26.github.io/brujula-academica/) · [Reportar un problema](https://github.com/PabloFernando26/brujula-academica/issues)

## Qué puedes hacer

| Área | Funcionalidad |
| --- | --- |
| Cursos y clases | Crear, editar y eliminar cursos; asignar color y bloques semanales; detectar clases superpuestas. |
| Entregas | Registrar fecha, prioridad y minutos estimados; marcar como completadas; identificar atrasos. |
| Planificación | Proponer bloques durante 14 días, descontando clases y respetando días, ventana horaria, pausas y máximo diario. Mostrar el trabajo que no cabe. |
| Datos | Guardar en el navegador, exportar/importar respaldo JSON validado y descargar calendario ICS con clases, entregas y estudio. |
| Uso cotidiano | Diseño adaptable, navegación por teclado, estados vacíos, datos de ejemplo y funcionamiento sin conexión tras la primera carga en HTTPS. |

## Por qué este proyecto aporta valor

El planificador es **determinista y transparente**. Ordena las entregas por fecha límite y prioridad, toma el primer espacio libre que cumple las preferencias y señala los minutos sin asignar. No afirma encontrar un horario óptimo ni usa una IA opaca. Si cambias una entrega, una clase o tu disponibilidad, se recalcula al instante.

La aplicación es **local primero**: no pide cuenta, no envía información a un servidor y no carga bibliotecas de terceros. Esto simplifica la puesta en marcha y hace visible una decisión de privacidad. Es un proyecto de portafolio, no un sistema institucional multiusuario.

## Ejecutar

**Para usarla:** abre la [demo](https://pablofernando26.github.io/brujula-academica/). No necesitas instalar Node.js. Empieza con datos de ejemplo y puedes vaciar el espacio en **Mis datos**.

**Para desarrollo local:** cualquier servidor HTTP estático sirve. Por ejemplo, si tienes Python:

```bash
python -m http.server 8000
```

Luego abre `http://localhost:8000`. La aplicación también puede abrirse como archivo para explorar la interfaz, aunque las funciones de almacenamiento y service worker dependen del navegador y del contexto seguro.

**Pruebas (solo para contribuir):** `node --test`. El repositorio las ejecuta automáticamente en GitHub Actions con Node 22 y sin instalar paquetes.

## Diseño técnico

```mermaid
flowchart LR
  UI[Interfaz HTML/CSS/JS] --> Core[Reglas puras: validación, choques, plan, ICS]
  UI --> Storage[(localStorage)]
  UI --> Backup[JSON / ICS]
  SW[Service worker] --> Cache[(Archivos de la app)]
```

- `core.mjs`: reglas de negocio sin dependencia del DOM. Facilita pruebas unitarias.
- `app.mjs`: estado, formularios, vistas y persistencia.
- `index.html` y `styles.css`: interfaz adaptable con componentes semánticos.
- `sw.js`: caché de archivos de la aplicación para uso sin conexión después de la primera carga HTTPS.
- `tests/core.test.mjs`: pruebas de fechas, superposición, planificación, validación e ICS.

### Límites conocidos

- Los datos quedan en el navegador actual. Si se borra su almacenamiento, se pierden; usa el respaldo JSON.
- El plan mira 14 días y no considera feriados, traslados, horas de sueño ni eventos de otros calendarios.
- El archivo ICS es una instantánea. Tras cambiar el plan, vuelve a exportarlo.
- Un SVG de icono único funciona en navegadores modernos, pero algunos instaladores PWA requieren iconos PNG adicionales.

## Criterios de calidad y referencias

Se tomaron como referencia las [Pautas WCAG 2.2](https://www.w3.org/TR/WCAG22/) para estructura, foco visible y adaptación. Esto no implica certificación de accesibilidad. La exportación usa el formato [iCalendar RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html). El funcionamiento sin conexión sigue el modelo de [Service Workers de MDN](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers), que requiere HTTPS o localhost. La persistencia usa [Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).

## Autor

Proyecto de [Pablo González](https://github.com/PabloFernando26), estudiante de Ingeniería Informática. Construido para mostrar diseño de producto, lógica de planificación, seguridad básica de frontend y pruebas automatizadas.

