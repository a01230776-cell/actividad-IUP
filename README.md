# Evently · Event Calculator · Product Performance (v1.1)

**Camila Betancourt Rico · A01230776 · Experimento individual v1.1**

El IUP original de tres módulos se conserva intacto en la raíz (`main`, etiqueta `iup-original-e717843`). La primera entrega experimental se conserva intacta en la rama `experimento/event-calculator-v1.0` y etiqueta `event-calculator-experimental-v1.0` (commit `de8f423`).

Esta versión simplificada (**v1.1**) vive en **`experimental/`**, en la rama `experimento/event-calculator-v1.1` (etiqueta `event-calculator-experimental-v1.1`), y corrige la complejidad de uso sin perder rigor experimental ni seguridad.

## Qué cambió en v1.1

- **Acceso directo por URL**: se eliminó el código de participación obligatorio, el inicio de sesión y cualquier contraseña para participantes.
- **Bienvenida mínima**: aviso breve de captura de datos, una casilla de consentimiento y un botón para comenzar. Identificador anónimo (`UUID`) generado automáticamente en el servidor.
- **Una actividad a la vez con barra de progreso**: las cinco actividades (cumpleaños, graduación, cambio de invitados, ajuste al presupuesto y comparación de cotizaciones) se presentan de forma secuencial con progreso visual (1 de 5 a 5 de 5).
- **Calculadora natural y captura automática**: se eliminó la obligación de registrar escenarios manualmente. Los cambios de parámetros, escenarios explorados, tiempos, intentos y resultados relevantes se capturan y sincronizan automáticamente.
- **Botón único por actividad**: «Guardar y continuar» (y «Guardar y finalizar» en la quinta actividad) guarda en una sola operación la configuración actual de la calculadora y la decisión final del participante.
- **Evaluación dual**: cada actividad se marca correcta solo si tanto la **configuración de datos en la calculadora** como las **decisiones/respuestas del participante** son correctas.
- **Resultado individual + comparación anónima al finalizar**: al cerrar la sesión, el participante consulta su reporte individual y una comparación anónima agregada con las sesiones reales anteriores en Supabase, sin necesitar token administrativo.
- **Protección de funciones administrativas y prevención de abuso**: `/reports.html`, `?report=all`, las trazas detalladas, la exportación JSON y las pruebas técnicas (`kind=technical`) permanecen protegidas por `ADMIN_TOKEN`. La API incluye reanudación automática por cookie `HttpOnly`, idempotencia por `requestId`, validación de origen (`Origin` y `Sec-Fetch-Site`) y límites de tasa por IP sin complicar el acceso.

## Estructura

- Raíz: IUP original de tres módulos (no se mezcla con el despliegue experimental).
- `experimental/public/`: interfaz editorial original de Evently (Marfil `#F8F5F0`, Beige `#E8DFD3`, Terracota `#B87962`, Gris oscuro `#292929`; tipografías `Cormorant Garamond` y `Plus Jakarta Sans`), calculadora, controlador de estudio y vistas de reporte.
- `experimental/server/tasks.js`: protocolo v1.1, escenarios, preguntas de decisión y calificación dual **solo en servidor**.
- `experimental/server/model.js`: estados, captura automática, tiempos, reportes individuales, comparación anónima segura (`publicComparison`) y comparativo administrativo (`comparison`).
- `experimental/api/study.js`: endpoint serverless para Vercel con cookie `HttpOnly`, control anti-abuso y token administrativo.
- `experimental/sql/schema.sql`: tabla `evently_sessions`, RLS forzado, privilegios restringidos a `service_role` (sin `DELETE`) y soporte para `v1.0` y `v1.1`.
- `experimental/tests/`: pruebas unitarias, API, navegador y prueba en vivo con Supabase.

## Instalación y pruebas locales

Requiere Node.js 22 o superior. No requiere dependencias npm externas para la aplicación ni las pruebas unitarias.

```sh
git switch experimento/event-calculator-v1.1
cd experimental
cp .env.example .env.local
# Configura SUPABASE_URL, SUPABASE_SECRET_KEY y ADMIN_TOKEN en .env.local (nunca los subas a Git)
npm test
npm run build
npm run dev
```

Abre `http://127.0.0.1:3000` (o `http://127.0.0.1:3000/reports.html` para el panel administrativo).

## Configuración en Supabase (`evently-calculator`)

1. Abre el proyecto dedicado **`evently-calculator`** en Supabase.
2. En **SQL Editor**, ejecuta el contenido de `experimental/sql/schema.sql` una sola vez (si ya habías ejecutado el SQL de v1.0, ejecuta únicamente el bloque `alter table` comentado al final de `schema.sql` para admitir `v1.1`).
3. Verifica que **Data API** esté habilitada exponiendo el esquema `public`.
4. Copia la **Project URL** (`SUPABASE_URL`) y la **Secret Key** (`SUPABASE_SECRET_KEY`, formato `sb_secret_...` o legacy `service_role`) al archivo `.env.local` y a las variables de entorno en Vercel. **Nunca expongas claves secretas en código cliente ni en GitHub.**

Variables de entorno requeridas (solo servidor):

| Variable | Uso |
| --- | --- |
| `SUPABASE_URL` | URL HTTPS del proyecto `evently-calculator` en Supabase |
| `SUPABASE_SECRET_KEY` | Clave secreta de servidor de Supabase |
| `ADMIN_TOKEN` | Token secreto aleatorio (ej. `openssl rand -hex 32`) para `/reports.html` y pruebas técnicas |

## Despliegue en Vercel

1. Importa tu repositorio `a01230776-cell/actividad-IUP` en un proyecto de Vercel (sin modificar repositorios de tus compañeras).
2. Selecciona la rama **`experimento/event-calculator-v1.1`** como Production Branch.
3. Configura:
   - **Root Directory:** `experimental`
   - **Framework Preset:** Other
   - **Node.js Version:** 24.x (o >=22)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Agrega las tres variables de entorno (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ADMIN_TOKEN`) como secretos de servidor.
5. Despliega, ejecuta `TEST_BASE_URL=https://TU-PROYECTO.vercel.app npm run test:live` para verificar escritura/lectura técnica en Supabase y comprueba en `/reports.html` que las pruebas técnicas queden excluidas del comparativo real.
6. Recomendado antes de compartir el enlace: activar Rate Limiting en **Vercel Firewall** sobre `/api/study` como capa adicional en el borde.
