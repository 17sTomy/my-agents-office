# My Agents Office

Una oficina en pixel art para trabajar con agentes de programación. Pedile una tarea al Jefe, seguí los archivos que toca cada agente y abrí su conversación desde el mapa. La interfaz y el servidor corren en Windows. Codex usa tu cuenta y Qwen se ejecuta localmente con PolyStrata y OpenCode en Ubuntu.

![Agentes programando, tomando café y jugando al bowling en la oficina animada](docs/office.gif)

[Ver una imagen estática](docs/office.png)

## Probar la oficina

Para ver la **demo sin proveedores**, abrí [public/index.html](public/index.html) desde el disco en un navegador. Los agentes y mensajes de ese modo son de ejemplo.

Para usar el servidor local en Windows con Node.js 22 o posterior, ejecutá en PowerShell lo siguiente.

```powershell
git clone https://github.com/17sTomy/my-agents-office.git
Set-Location my-agents-office
npm start
```

Abrí [Mi oficina](http://127.0.0.1:8741/). El servidor usa los módulos incorporados en Node. No requiere instalar paquetes npm. El puerto se puede cambiar con `PORT`.

### Acceso desde el escritorio de Windows

Con PowerShell 7, Node.js y Microsoft Edge instalados, creá el acceso directo desde la carpeta de la aplicación.

```powershell
.\scripts\install-desktop.ps1
```

Al abrir **Mi Oficina** desde el escritorio, el lanzador inicia el servidor si hace falta y abre una ventana independiente. El equipo conserva el estado de la oficina y Qwen arranca cuando recibe trabajo. Mantené la carpeta en la misma ubicación o repetí la instalación tras moverla.

También podés usar **Instalar** desde Edge si el navegador ofrece instalar la PWA. Para iniciar el servidor después de reiniciar Windows, usá el acceso creado por el script.

## Primer encargo

En **Archivos**, agregá una carpeta de trabajo. Para que Codex y Qwen colaboren sobre los mismos archivos, elegí una carpeta de Windows accesible desde Ubuntu bajo `/mnt`. Conviene empezar con un repositorio con los cambios previos guardados, para que el revisor pueda comparar el resultado.

> Prepará una especificación breve para agregar un contador de caracteres al chat. Delegá solo ese cambio a Qwen y, cuando termine, pedile a Codex que lo revise en solo lectura.

El Jefe puede reutilizar una sesión libre o crear una nueva. Si se solicitó la revisión y Qwen entrega un resultado, la oficina inicia otro turno de Codex con permisos de lectura en el mismo proyecto. El informe aparece en el chat del Jefe. Revisá los cambios y las pruebas antes de aceptarlos.

Los subagentes aparecen cuando el proveedor informa una tarea. Reciben un nombre y un retrato aleatorios. Sobre el personaje podés ver quién pidió el trabajo y su actividad. Cuando terminan, el informe va al chat del padre y el personaje sale del mapa. En **Equipo → Historial** podés leer la conversación sin reactivarlo.

| Control | Qué hace |
| --- | --- |
| **+ Nuevo agente** | Elegí proveedor, proyecto, nombre y retrato. Dejá los campos opcionales en blanco para generar un personaje. |
| **Equipo** | Activá, ocultá o editá una sesión. Borrarla elimina su historial local y el de sus hijos en la oficina. Las sesiones originales del proveedor se conservan. |
| **Mapa** | Seleccioná un personaje para hablarle. Usá los controles de zoom y arrastrá para desplazarte. Las acciones de trabajo se basan en eventos reales. Las actividades de descanso son animaciones. |
| **Frenar** | Interrumpe un turno o lo retira de la cola. Cuando el proveedor controla a un subagente puede ser necesario interrumpir el turno padre. |
| **Apagar Qwen** | Cancela los turnos locales de Qwen y detiene la instancia configurada de PolyStrata. Un mensaje directo a Qwen puede volver a iniciarla. |
| **Cerrar oficina** | Tras confirmar, frena los turnos, apaga PolyStrata y ejecuta `wsl.exe --shutdown`. El servidor de la oficina queda disponible para reabrirla. |

> [!WARNING]
> El cierre detiene **todas** las distribuciones WSL y puede interrumpir procesos ajenos a la oficina, incluido Docker. Guardá tu trabajo antes de confirmar. Cerrar la pestaña del navegador no ejecuta ese apagado.

## Proveedores

**Codex.** Instalá e iniciá sesión en Codex CLI para Windows. La oficina busca el paquete npm junto a Node y luego el ejecutable `codex.exe` o la ruta indicada por `OFFICE_CODEX`. Usa App Server por entrada y salida estándar. Elige el modelo predeterminado del catálogo de la cuenta y muestra el modelo y esfuerzo reportados por la sesión. El Jefe y las revisiones automáticas trabajan en modo de lectura. Otros agentes directos pueden editar el proyecto.

**Qwen local.** La integración está preparada para un entorno específico. El repositorio incluye el lanzador y el control de recursos. Los pesos, binarios, bibliotecas y la configuración de OpenCode se instalan por separado.

- Windows con PowerShell 7 (`pwsh.exe` u `OFFICE_PWSH`), Python y una instalación CUDA de PolyStrata en `%LOCALAPPDATA%\PolyStrata`. [El lanzador](scripts/polystrata/start.ps1) enumera las rutas esperadas del motor, las dependencias, los dos GGUF de Qwen4 35B A3B UD-IQ2_XS y el perfil de expertos.
- WSL con la distribución `Ubuntu-24.04`, OpenCode en `$HOME/.opencode/bin/opencode` y soporte para ACP y `opencode api`. Configurá el proveedor `polystrata` y el modelo `polystrata/qwen4-35b-a3b-ud-iq2-xs`. Comprobá que Ubuntu llegue al servicio de Windows en `http://127.0.0.1:8095/v1`.
- El perfil usa una ventana de 131 072 tokens y un turno local por vez. Cuando OpenCode ofrece `xhigh` y el esfuerzo está en `default`, la oficina selecciona `xhigh`. Las carpetas exclusivas de Ubuntu son compatibles con Qwen. La revisión de Codex de Windows requiere una carpeta Windows.
- El lanzador exige al menos 9 GiB de RAM disponible y un disco por debajo del 95 % de actividad para iniciar. [El control de recursos](scripts/polystrata/guard.ps1) detiene su proceso si quedan 3 GiB o menos de RAM disponible o si el disco alcanza el 95 % durante 8 segundos. Estas protecciones corresponden al proceso iniciado por el lanzador.

## Datos y desarrollo

El servidor escucha en la interfaz local. No lo expongas a Internet. La lista de carpetas se guarda en `projects.json` y los mensajes en `%LOCALAPPDATA%\MiOficina\agents.json` o en `OFFICE_CHAT_STORE`. Estos archivos pueden contener datos privados. Codex puede recibir contenido del proyecto y el informe de Qwen cuando se solicita una revisión.

Ejecutá `npm test` para probar las actividades, el movimiento, la personalización de personajes, la cola de Qwen y la delegación a Codex. La suite usa datos simulados y no enciende los modelos.

El GIF se genera con el mismo código que dibuja el mapa y un elenco de demostración. Para regenerarlo, ejecutá `node scripts/render-preview.cjs` con Node.js 22.12 o posterior y los módulos opcionales `@napi-rs/canvas@0.1.100` y `sharp@0.35.5` disponibles en `NODE_PATH`.
