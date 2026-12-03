# Evently · Event Calculator · Product Performance

**Camila Betancourt Rico · A01230776 · Experimento individual v1.0**

El IUP de tres módulos se conserva en la raíz. Su historial original parte del commit `e717843` y de la etiqueta `iup-original-e717843`. Los únicos cambios en sus páginas son correcciones de rutas: el repositorio tiene archivos planos, no carpetas `styles`, `js`, `snippets`, `tests` ni `assets/images`. Las dos fotografías originales existen y ahora se referencian correctamente. No se modificaron su CSS ni su lógica JavaScript.

La versión independiente está en **`experimental/`**. Solo publica Event Calculator, instrucciones, consentimiento y reportes privados. La rama de trabajo es `experimento/event-calculator-v1.0`; la etiqueta `event-calculator-experimental-v1.0` fija la primera entrega. No mezclar esta rama con el IUP para desplegar el experimento. No se toca ningún repositorio de compañeras.

## Estructura

- Raíz: IUP, sus tres módulos, imágenes, registros locales originales y prueba original `test-plan.html`.
- `experimental/public/`: interfaz, CSS original con pequeños ajustes de contenedores, utilidades y calculadora sin almacenamiento local. Conserva tipografías Cormorant Garamond / Plus Jakarta Sans y paleta original. La fórmula y desglose se verifican contra el original.
- `experimental/server/tasks.js`: protocolo, respuestas esperadas y calificación **solo en servidor**.
- `experimental/server/model.js`: estados, tiempos, intentos y reportes.
- `experimental/api/study.js`: endpoint Vercel con autenticación por cookie de sesión y token de administración.
- `experimental/sql/schema.sql`: instalación de tabla, RLS y privilegios.
- `experimental/tests/`: cálculos, seguridad, integración simulada, navegador y prueba de Supabase real.

## Instalación local

Requiere Node.js 22.9 o superior (recomendado Node 24) y npm. La aplicación y pruebas unitarias no requieren paquetes externos.

```sh
git switch experimento/event-calculator-v1.0
cd experimental
cp .env.example .env.local
# Completa .env.local en tu editor; nunca lo agregues a Git.
npm test
npm run build
npm run dev
```

Abre `http://127.0.0.1:3000`. No abras el HTML como `file://`: necesita su API. `npm run build` copia exclusivamente `public/` a `dist/`. El servidor local también limita los archivos estáticos a `public/`. SQL, tests, claves y respuestas del servidor no forman parte del directorio público.

Para inspeccionar el IUP por separado, sirve la raíz con un servidor estático y abre `index.html` o `test-plan.html`. Su almacenamiento local sigue siendo el comportamiento original; **no es almacenamiento ni evidencia del experimento**.

## Supabase: pasos manuales necesarios

1. Crea o selecciona un **proyecto dedicado a Evently** en tu cuenta de Supabase. El proyecto conectado detectado durante la implementación, “Museo Arocena”, estaba inactivo y no se modificó. No se creó un proyecto de pago.
2. Ejecuta `experimental/sql/schema.sql` una vez en SQL Editor. No vuelvas a ejecutar el `CREATE TABLE` sobre una tabla existente. Para futuros cambios, crea migraciones versionadas sin borrar sesiones.
3. Comprueba que Data API está habilitada y expone el esquema `public`.
4. Obtén la URL del proyecto y su clave secreta del servidor (`sb_secret_…`; también se admite el JWT legacy `service_role`). Configúralas directamente en `.env.local` y Vercel; **no las pegues en el chat, HTML ni GitHub**.
5. Revisa Database/Security Advisors. Las tablas no permiten acceso de los roles `anon` ni `authenticated`; RLS está activado y no existen políticas públicas. La API usa el rol privilegiado exclusivamente en servidor, con autorización propia en cada operación.

Variables necesarias, todas **del servidor**, sin prefijos `PUBLIC_`, `NEXT_PUBLIC_` ni `VITE_`:

| Variable | Valor que debes proporcionar |
| --- | --- |
| `SUPABASE_URL` | URL HTTPS del proyecto dedicado |
| `SUPABASE_SECRET_KEY` | Clave secreta de ese proyecto, solo en servidor |
| `ADMIN_TOKEN` | Secreto aleatorio para consultar reportes e iniciar pruebas técnicas |
| `PARTICIPANT_CODE` | Código de acceso que entregarás a participantes reales |

Genera secretos independientes, por ejemplo con `openssl rand -hex 32`. Introduce el token administrador únicamente en `/reports.html`. Se conserva solo en memoria durante esa página; no se guarda en localStorage ni en la URL. Cierra el acceso después de usarlo. La cookie participante es HttpOnly, SameSite=Strict y Secure en producción; dura 24 horas. Supabase almacena solo el hash del token de sesión. No se solicitan nombres ni correos.

La tabla guarda cada sesión con un documento JSON versionado y revisiones atómicas. Las actualizaciones usan comparación de revisión para evitar pérdidas por concurrencia. Cada operación tiene UUID para no duplicar capturas/intentos al reintentarla. El rol de servidor tiene SELECT/INSERT/UPDATE, sin DELETE; la aplicación no ofrece borrado de evidencia. Una persona administradora de Supabase conserva sus facultades administrativas.

## Vercel: despliegue independiente

1. Importa **tu** repositorio `a01230776-cell/actividad-IUP` en un proyecto nuevo de Vercel; no uses el de tus compañeras.
2. Elige la rama `experimento/event-calculator-v1.0` para este despliegue (configúrala como Production Branch del nuevo proyecto si lo vas a publicar).
3. Define **Root Directory = `experimental`**, Framework Preset = Other, Node.js = 24, Build Command = `npm run build`, Output Directory = `dist`. La carpeta `api/` contiene la función Node que Vercel despliega junto al sitio.
4. Configura las cuatro variables anteriores en el entorno correspondiente, como secretos/sensitive cuando esté disponible. Usa un proyecto Supabase de pruebas para previews o reserva producción para participantes reales.
5. Despliega y visita `/`, `/reports.html` y `/api/study`. Sin sesión, la API devuelve 401; es el comportamiento esperado. No recopiles participantes hasta verificar SQL, permisos y guardado real.
6. Configura límites de solicitudes en Vercel Firewall para `/api/study` antes de distribuir públicamente el enlace. Los códigos de acceso reducen entradas no autorizadas, pero no sustituyen límites contra fuerza bruta. No hay CORS público; se rechazan POST de otros orígenes.
7. Ejecuta la prueba técnica descrita abajo contra la URL desplegada. Comprueba que el panel solo cuenta como evidencia las sesiones reales. Evita cambiar variables o código durante la recolección; una revisión experimental nueva debe tener otra versión y etiqueta Git.

Referencias de configuración: [API segura de Supabase](https://supabase.com/docs/guides/api/securing-your-api) y [funciones Node de Vercel](https://vercel.com/docs/functions/runtimes/node-js).

## Protocolo para la investigadora (no entregar al participante antes del cierre)

Objetivo: evaluar desempeño individual de Event Calculator. Hipótesis por sesión: al menos **4 de 5 tareas correctas**, sin asistencia autodeclarada, en una sesión completa de **600 a 900 segundos inclusive**. Una sesión incompleta no cumple; una activa queda pendiente. Esto es una regla operacional por sesión, no una prueba estadística de causalidad.

Las instrucciones solicitan reservar 15 minutos y aproximadamente 2–3 minutos por tarea para explorar, capturar y contrastar al menos tres escenarios distintos. Son 15 configuraciones y 23 respuestas numéricas. **No se fuerzan esperas ni se inventa tiempo de interacción**. Un piloto técnico debe comprobar si la carga alcanza diez minutos en la población elegida. Si alguien termina antes, se conserva como resultado desfavorable; no se alarga ni se elimina la sesión.

Todos los importes son MXN. Fórmula original: `invitados × comida + decoración + lugar`. Promedio: total/invitados; con cero invitados se muestra una indicación en lugar de dividir entre cero. Cada tarea requiere guardar tres configuraciones distintas antes de responder; el sistema no indica si son correctas. Una tarea es correcta solo si todas las respuestas de su **último intento enviado** coinciden con la rúbrica con tolerancia menor a $0.011. Se conserva cada intento anterior, correcto o incorrecto. La respuesta final debe guardarse antes de continuar.

| Tarea | Configuraciones | Respuestas esperadas, en orden de los campos |
| --- | --- | --- |
| Cumpleaños | 40×180 + 2200 + 3500; luego 50 invitados; luego 40×210 | 12900; 322.50; 14700; 14100 |
| Graduación | 120×320 + 8500 + 15000; luego 100 invitados; luego lugar 12000 | 61900; 38400; 55500; 52500 |
| Invitados | 60, 85 y 45 invitados; comida 250; decoración 4000; lugar 6000 | 25000; 31250; 6250; 21250; 472.22 |
| Presupuesto | 80 invitados, decoración 4000, lugar 7000; comida 300, 250 y máximo para total 30000 | 35000; 5000; 31000; 237.50; 30000 |
| Comparación | A: 90×280 + 5000 + 8000; B: 90×310 + 3500 + 6000; B con 110 invitados | 38200; 37400; 800; 415.56; 43600 |

Las respuestas y la hipótesis se entregan a la interfaz únicamente después de cerrar la sesión. El repositorio contiene la rúbrica para reproducibilidad; **comparte la URL desplegada, no el README ni el código con participantes antes de participar**. Un repositorio público no puede ocultar su contenido a quien lo busque deliberadamente.

La asistencia se registra con una casilla irreversible durante la sesión; es autodeclarada y no demuestra ausencia de ayuda externa. No se registran movimientos del ratón, audio ni pantalla. No se deduce la identidad de una persona: varias sesiones de un mismo navegador o persona no son participantes únicos comprobados.

## Mediciones, incompletas y reportes

- Inicio después de consentimiento y confirmación de Supabase. UUID aleatorio por sesión y versión fija v1.0.
- Tiempo de cada tarea: reloj del servidor entre su apertura y «Continuar». Incluye lectura, pausas, red y revisiones; no equivale a tiempo de actividad física.
- Intento: cada envío válido de respuestas. Ediciones no enviadas son borrador, no intentos evaluables.
- Capturas y respuestas se confirman inmediatamente en Supabase. Cada 15 segundos se guarda el borrador válido y el último contacto. El cierre de pestaña intenta un último envío; no es garantizable sin red.
- Recargar recupera de Supabase mediante cookie. No hay reemplazo por localStorage ni cola persistente local. Ante fallo de red, conserva la pestaña abierta y usa «Reintentar guardado». No se anuncia éxito si Supabase no confirma.
- Retirarse cierra explícitamente como incompleta. Una sesión activa sin contacto durante más de dos minutos aparece como **incompleta provisional**, con tiempo estimado hasta el último contacto; retomar la sesión vuelve a mostrarla activa. Se conserva el registro aunque no haya respuestas.
- La exactitud es correctas/5 × 100, incluyendo tareas no terminadas en el denominador. «Completada» significa que se envió respuesta y se avanzó; puede ser incorrecta. Una respuesta de una tarea abandonada se conserva, pero no cuenta como tarea completada.
- Reporte individual: al cierre, solo la sesión propia. Panel `/reports.html`: comparativo por versión y sesión anónima, tiempos, intentos, asistencia, aciertos, cumplimiento y detalle individual. Incluye desfavorables e incompletas; marca pendientes y estimaciones.
- El comparativo consulta todas las páginas de Supabase, excluye `kind=technical` y exporta JSON de sesiones reales. No trae datos de demostración ni fallbacks inventados. Con cero sesiones informa «Sin datos reales».
- No se establece una conclusión grupal o comparación causal sin tamaño de muestra, diseño y datos suficientes. Los promedios incluyen todas las sesiones reales, incluidas en curso; sus estados quedan visibles.

## Pruebas y estado de verificación

```sh
cd experimental
npm test
npm run build
npm run dev
# En otra terminal, después de configurar .env.local y SQL:
npm run test:live
# Para la URL desplegada:
TEST_BASE_URL=https://TU-PROYECTO.vercel.app npm run test:live
```

`test:live` usa el token administrador de `.env.local`, crea dos sesiones **técnicas**, completa una, abandona otra y comprueba lectura, evaluación y exclusión del comparativo. No crea participantes reales. Debe ejecutarse en un entorno limpio sin una sesión activa previa de ese cliente. Las pruebas técnicas rápidas no cumplen la duración y se conservan excluidas.

Para repetir la prueba de navegador: instala Playwright en tu entorno de pruebas y Chrome, inicia el servidor y ejecuta `node tests/browser.js`. Puede indicarse la ruta de su módulo con `PLAYWRIGHT_MODULE`. Es una prueba con API simulada, claramente separada de la prueba real anterior. No añade datos a Supabase.

Verificación realizada en esta entrega:

- **13 pruebas locales aprobadas**: fórmula y desglose original, quince escenarios, precisión, hipótesis y límites, rutas HTML/CSS/JS/imágenes, secretos fuera de recursos públicos, reintentos, consentimiento, autorización, aislamiento de cookies, recuperación, cierres, exclusión técnica y retención de errores.
- **Chrome aprobado**: consentimiento, cinco tareas, cálculo visible, error simulado/reintento, recarga, cierre, reporte individual, comparativo sin datos reales y ancho móvil de 390 px. Cero errores de JavaScript en ese recorrido.
- **Build aprobado**: solo `public/` en `dist/`.
- **Pendiente**: ejecutar SQL en un proyecto dedicado, verificar RLS con su clave pública y conectarse a Supabase real; ejecutar `test:live`; desplegar/verificar la URL Vercel. No se afirma que estas comprobaciones hayan pasado sin credenciales.
- **Pendiente metodológico**: piloto de duración y sesiones reales. No hay participantes ni resultados experimentales inventados.

## Conservación mediante Git

El historial local incluye el IUP original y la entrega experimental. Para publicar la rama y etiquetas en **tu propio repositorio**, si aún no se sincronizaron:

```sh
git push origin experimento/event-calculator-v1.0
git push origin iup-original-e717843 event-calculator-experimental-v1.0
```

No hagas `push --force` ni reemplaces la rama original. Las modificaciones futuras deben conservar esta etiqueta; usa nuevos commits y otra versión para cambios de protocolo. Los secretos y `dist/` están excluidos de Git.
