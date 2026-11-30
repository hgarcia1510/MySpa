# MySPA

Sistema de reservaciones para un spa. El proyecto tiene 4 partes:

| Carpeta | Qué es | Tecnología |
|---|---|---|
| `api/` | Servidor (backend) | Node.js + Express + MySQL |
| `myspaweb/` | Página web | React + Vite |
| `myspamovil/` | App móvil | React Native + Expo |
| `compartido/` | Código que usan las otras 3 (validaciones, costos, cliente de la API) | JavaScript |
| `baseDatos/` | Script SQL de la base de datos | MySQL |

> La **API debe estar corriendo** para que funcionen la web y la app móvil.

---

## 0. Requisitos (instalar una sola vez)

- **Node.js 20 o superior** → https://nodejs.org (versión LTS)
- **MySQL 8** (o XAMPP/WAMP con MySQL) encendido
- **Git**
- Para la app móvil: la app **Expo Go** en tu celular Android/iPhone (Play Store / App Store)

Clonar el proyecto:

```bash
git clone https://github.com/TU_USUARIO/MySpa.git
cd MySpa
```

---

## 1. API (backend)

```bash
cd api
npm install
```

Crea el archivo de configuración copiando el ejemplo:

```bash
copy .env.example .env
```

(En Mac/Linux: `cp .env.example .env`)

Abre `api/.env` y pon **tu contraseña de MySQL** en `BD_CONTRASENIA` (y tu usuario en `BD_USUARIO` si no es `root`).

Arranca la API:

```bash
npm run dev
```

Debe decir `API MySPA en http://localhost:3000/api`.

- **La primera vez crea sola la base de datos `mySpa`** con el script de `baseDatos/mySpa.sql`.
- Usuario inicial: **`admin` / `admin123`** (rol Empleado).
- Si quieres borrar y recrear la base de datos desde cero:
  ```bash
  node --env-file=.env src/config/inicializarBaseDatos.js --reiniciar
  ```

Deja esta terminal abierta.

---

## 2. Página web

En **otra terminal**:

```bash
cd myspaweb
npm install
npm run dev
```

Abre **http://localhost:5173** en el navegador.

- Los clientes nuevos se registran desde la web (`/registro`).
- Si la API está en otra computadora, crea `myspaweb/.env` con:
  `VITE_URL_API=http://IP_DE_LA_PC:3000`

### Instalarla como app (PWA)

La PWA se prueba con la versión compilada (en `npm run dev` no hay service worker):

```bash
cd myspaweb
npm run build
npm run preview
```

Abre **http://localhost:4173** y usa el botón **Instalar** de la barra de direcciones de Chrome o Edge.

- **Funciona sin conexión**: si no hay internet o la API está apagada, la app abre todas las pantallas con la última información guardada y muestra un aviso arriba. Al estar en línea, la app guarda por adelantado los datos de todas las pantallas del usuario (no hace falta abrirlas antes). Los cambios (altas, reservaciones, etc.) solo se guardan con conexión. Al cerrar sesión se borran los datos guardados.
- Para instalarla en un celular la página y la API deben publicarse con **HTTPS**.
- Los reducers (`useReducer`) están en `myspaweb/src/reductores/`.

---

### Dashboard del administrador

Entra como empleado (`admin` / `admin123`) → menú **Dashboard**. Tiene pestañas de Resumen (KPIs, objetivos e hitos), Ventas y engagement, Clientes (demografía, retención, cohortes, comportamiento), Marketing (gasto, ROI, tráfico), Feedback (reseñas y encuesta NPS), Competencia, y Tendencias / DAFO.

- Los gastos de publicidad, competidores, DAFO y metas se capturan desde el mismo dashboard.
- Los clientes califican sus servicios atendidos en **Mis reservaciones → Calificar**.
- Las visitas, el tiempo de permanencia y las instalaciones se registran solos desde la web y la app.
- Para ver el dashboard con datos de ejemplo (12 meses):
  ```bash
  cd api
  npm run datosDemo              # agrega datos demo (clientes demo_1… / demo123)
  npm run datosDemo -- --borrar  # quita solo los datos demo
  ```

---

## 3. App móvil

En **otra terminal**:

```bash
cd myspamovil
npm install
npx expo start
```

Aparece un **código QR**. Tienes 3 formas de abrir la app:

### a) En tu celular por Wi‑Fi (la más fácil)
1. El celular y la PC deben estar en **la misma red Wi‑Fi**.
2. Abre **Expo Go** y escanea el QR (en iPhone, con la cámara).
3. La app encuentra la API sola (usa la IP de tu PC con el puerto 3000).

Si se queda cargando o no conecta a la API: en Windows pon tu red como **Privada** y permite los puertos 8081 y 3000 en el firewall (PowerShell como administrador):
```bash
New-NetFirewallRule -DisplayName "MySpa Expo y API" -Direction Inbound -Protocol TCP -LocalPort 8081,3000 -Action Allow -Profile Any
```

### b) En tu celular Android por cable USB (sin depender del Wi‑Fi)
1. En el celular activa **Opciones de desarrollador → Depuración USB** y conéctalo.
2. Redirige los puertos por el cable:
   ```bash
   adb reverse tcp:8081 tcp:8081
   adb reverse tcp:3000 tcp:3000
   adb reverse tcp:5173 tcp:5173
   ```
   (`adb` está en `%LOCALAPPDATA%\Android\Sdk\platform-tools\` si tienes Android Studio)
3. Crea `myspamovil/.env` con:
   ```
   EXPO_PUBLIC_URL_API=http://localhost:3000
   ```
4. Arranca con:
   ```bash
   npx expo start --localhost --android -c
   ```

> Si desconectas el cable, repite el paso 2. Para volver a usar Wi‑Fi o emulador, **borra** `myspamovil/.env`.

### c) En el emulador de Android Studio
1. Abre un emulador desde Android Studio (Device Manager → ▶).
2. Corre `npx expo start` y presiona **`a`**.
3. Si la app abre pero no carga datos, crea `myspamovil/.env` con
   `EXPO_PUBLIC_URL_API=http://10.0.2.2:3000` y reinicia con `npx expo start -c`.

En la terminal de Expo: **`r`** recarga la app, **`Ctrl+C`** la detiene.

### d) Como app normal, sin Expo Go (APK instalable)

La app se compila en tu PC y se instala como cualquier otra (ícono de MySPA, sin Expo Go y sin `npx expo start`).

Requisitos (una sola vez):
1. **Android Studio** instalado (trae el SDK y Java).
2. **Rutas largas en Windows** (sin esto falla con `Filename longer than 260 characters`). En PowerShell **como administrador** y luego **reinicia la PC**:
   ```powershell
   New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force
   ```
3. **CMake 3.31.6**: Android Studio → Settings → Languages & Frameworks → Android SDK → pestaña **SDK Tools** → marca *Show Package Details* → en **CMake** marca **3.31.6** → Apply.
4. Crea (o edita) el archivo `%USERPROFILE%\.gradle\gradle.properties` con la línea:
   ```
   android.cmakeVersion=3.31.6
   ```

En cada terminal nueva de PowerShell donde vayas a compilar:
```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
```

Compilar el APK (pon la IP de tu PC en la red Wi‑Fi; la ves con `ipconfig`):
```powershell
cd myspamovil
npx expo prebuild --platform android      # crea la carpeta android/ (solo la primera vez o si cambias app.json)
cd android
$env:EXPO_PUBLIC_URL_API = "http://192.168.100.15:3000"
.\gradlew.bat assembleRelease
```
El APK queda en `myspamovil/android/app/build/outputs/apk/release/app-release.apk`.

Instalarlo:
- Con el celular conectado por USB (depuración USB activada): `adb install -r app\build\outputs\apk\release\app-release.apk`
- O copia el `.apk` al celular y ábrelo (acepta "instalar apps de origen desconocido").

Notas:
- La **API** debe estar encendida en la PC y el celular en la **misma red Wi‑Fi** (y el puerto 3000 permitido en el firewall, ver arriba).
- Si cambia la IP de tu PC no hace falta recompilar: en la pantalla **"No hay conexión con el servidor"** escribe la nueva IP y toca **Guardar dirección y reintentar** (se guarda en el celular). Por cable USB también sirve `adb reverse tcp:3000 tcp:3000` y escribir `localhost`.
- **Mapa de la sucursal**: en la app instalada Google exige una clave de Google Maps. Sin clave se muestra un botón **"Ver en Google Maps"**. Si tienes clave, compila con `$env:GOOGLE_MAPS_API_KEY = "tu_clave"` y vuelve a correr `npx expo prebuild --platform android --clean`.
- Alternativa en la nube (sin Android Studio): `npx eas-cli@latest build -p android --profile preview` (requiere cuenta de Expo).

---

## Usuarios y roles

Solo hay dos roles: **Empleado** y **Cliente**.

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `admin123` | Empleado (Gerente) |

- **Empleado** (web y móvil): reservaciones, servicios, sucursales, horarios, clientes, productos, salas.
- **Cliente**: se registra en la web; en la app ve sus reservaciones, salas y sucursales.

---

## Bitácora (log) del sistema

Todo lo que pasa en el sistema queda en el archivo **`api/logs/bitacora.txt`** (una línea por evento): inicios y cierres de sesión (también los fallidos), cada pantalla que se abre en la web, consultas, altas, cambios, bajas, cancelaciones, calificaciones, correos, errores, arranque/apagado del servidor y las pruebas automatizadas.

Columnas: `Fecha | Nivel | Origen | Plataforma | Usuario | Rol | Acción | Detalle | Método | Ruta | Estado | Duración (ms) | IP`
- **Origen** distingue a una persona (`Usuario`), las pruebas (`Prueba automatizada`) y el servidor (`Sistema`).
- **En Excel**: menú del administrador (arriba a la derecha) → **Bitácora (Excel)** o **Bitácora (.txt)**. También desde la terminal:
  ```bash
  cd api
  npm run exportarBitacora   # crea api/logs/bitacora.xlsx (hojas "Bitácora" y "Resumen")
  ```

---

## Pruebas automatizadas (Selenium)

Abren Chrome y usan la web como una persona: página pública, login fallido, registro de un cliente nuevo, navegación del cliente, login del administrador, dashboard (todas las pestañas), alta/edición/baja de un tratamiento, reservación nueva y su cancelación, paginado y detalle de Servicios, baja del cliente de prueba y descarga de la bitácora. **Al terminar siempre cierran la sesión** (aunque alguna prueba falle).

Requisitos: Google Chrome instalado, y la **API** y la **web** encendidas (`npm run dev` en `api` y en `myspaweb`).

```bash
cd pruebas
npm install
npm test
```

- Para no ver el navegador: `set HEADLESS=1 && npm test` (PowerShell: `$env:HEADLESS=1; npm test`).
- Resultados en `pruebas/resultados/`: `ultimo-reporte.txt` (un reporte por ejecución), `capturas/` (pantalla de cada prueba fallida) y `descargas/` (la bitácora en Excel y .txt que bajó la prueba).
- Todo lo que hacen las pruebas también queda en `api/logs/bitacora.txt` con origen **Prueba automatizada**.
- Los clientes y tratamientos de prueba quedan **inactivos** al final; los correos van a un dominio `.test`, así que no se envían.

---

## Pruebas del código compartido

```bash
cd compartido
npm test
```

---

## Problemas comunes

| Problema | Solución |
|---|---|
| `Access denied for user 'root'` | La contraseña de MySQL en `api/.env` está mal. |
| `ECONNREFUSED 127.0.0.1:3306` | MySQL no está encendido. |
| La web/app dice que no puede conectar | La API no está corriendo (`npm run dev` en `api/`). |
| `Unable to resolve "expo-linear-gradient"` (u otro paquete) | Corre `npm install` dentro de `myspamovil/`. |
| Expo Go no abre el QR | Misma red Wi‑Fi, red Privada en Windows, o usa el cable USB (opción b). |
