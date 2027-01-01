# Auralis NMS

Editor de guardados y gestor de mods para No Man’s Sky en Windows, desarrollado bajo el nombre de **OscarD0823**.

## Abrir el hangar

Descarga el ZIP de Windows x64, extráelo y ejecuta **Auralis NMS.exe** en su carpeta. En **Hangar → Ver demostración** puedes recorrer el editor con datos de ejemplo. [Descargar Auralis NMS](https://github.com/OscarD0823/auralis-nms/releases/latest)

También puedes abrir una partida HG, un archivo de cuenta o una copia JSON en el **editor web**. El navegador procesa los datos en tu equipo y descarga las ediciones como copias JSON. En el Hangar puedes volver a descargar el archivo original. [Abrir Auralis NMS en el navegador](https://oscard0823.github.io/Pagina-Principal/auralis-nms/)

El Hangar lee directamente los guardados locales de Steam. Si seleccionaste una ranura, usa su archivo más reciente entre el autoguardado y el punto de restauración. Si aún no seleccionaste una y hay un solo perfil, abre su ranura más reciente. **Actualizar del juego** vuelve a leer el perfil y muestra la nave activa. **Ver otra** recorre las naves, corbetas, el carguero y las naves archivadas. **Añadir foto** vincula una captura local al aspecto de la nave que estás viendo.

En **Naves → Archivo de naves** puedes consultar los diseños que ya guardaste, incluida su variante y semilla. Para recuperar una nave archivada en la partida, usa la terminal de gestión de flota en el puente del carguero. [Archivo de naves introducido en Worlds Part II](https://www.nomanssky.com/worlds-part-ii-update/)

Para abrir tus archivos, usa **Buscar perfiles** o **Abrir guardado**. En Steam para PC, los perfiles suelen estar en `%APPDATA%\HelloGames\NMS`. Puedes cargar a la vez una partida y el archivo `accountdata.hg` de su cuenta. Si la partida contiene un contexto de expedición compatible, el selector del editor permite trabajar en ese contexto.

| Sección | Operaciones |
| --- | --- |
| Recompensas | Consultar qué premios están registrados en la cuenta y cuáles se reclamaron en la partida del mismo perfil. Preparar altas por separado, por expedición o en lote. El catálogo inicial contiene 435 drops y 293 entradas de las expediciones 1 a 23. |
| Naves | Editar nombre, clase, bonificaciones base y semilla. Añadir diseños raros en una plaza libre o aplicar su aspecto a una nave compatible. Elegir variantes Calamar y Royal en naves Exóticas. Cambiar piezas compatibles de fabricación. |
| Corbetas | Editar las piezas de una corbeta existente, mover piezas en tres ejes e importar o exportar su plano. Las sustituciones de módulos se eligen dentro de la categoría de la pieza. La importación necesita una corbeta de destino ya construida. |
| Carguero | Editar nombre, clase, semillas y bonificaciones base de hipermotor y flota. Consultar espacios de tecnología y carga y abrir las ranuras supercargadas y los módulos desde su ficha. |
| Fragatas | Editar nombre, clase, semilla, rasgos, estadísticas y contadores de expediciones. Consultar el estado de daños de cada fragata. |
| Asentamientos | Editar población, felicidad, productividad, mantenimiento y deuda de los asentamientos que administras. |
| Tecnologías | Añadir y retirar supercarga en casillas disponibles y desbloquear planos por categoría o individualmente. |
| Módulos | Consultar y cambiar la semilla de las mejoras instaladas en el exotraje, las naves, las multiherramientas, el carguero y las exonaves. El editor conserva la posición y la familia del módulo. |
| Banco de semillas | Guardar semillas instaladas o ingresarlas manualmente. Comparar dos semillas de una familia con estadísticas observadas o una tabla de referencia de Pi. |
| Mods | Instalar ZIP o carpetas de recursos, activar y desactivar mods, desinstalarlos y recuperarlos. |

## Panel en vivo

Con Auralis y No Man’s Sky abiertos, pulsa **Ctrl + Mayús + F10** o abre **Configuración → Abrir panel en vivo**. Si la pantalla completa exclusiva cubre el panel, selecciona el modo ventana sin bordes en el juego. Auralis detecta la instalación de Steam o usa la que selecciones en **Mods**.

| Control | Acción durante la partida |
| --- | --- |
| Recargar equipo | Abre el menú rápido. Con un atajo asignado, abre la opción de recarga de la tecnología que elegiste en el juego. |
| Instalar tecnología | Abre el inventario con **Vista** en el mando o **Tab** en el teclado. Selecciona la tecnología disponible desde una casilla de equipo. |
| Invocar o cambiar nave | Abre el menú rápido. Con un atajo asignado, selecciona la opción de invocación de una nave propia. |
| Invocar carguero | Abre el menú rápido para elegir el carguero cuando el juego permita invocarlo. |

Para asignar un número, abre el menú rápido con **X**, resalta el comando de recarga o de nave y pulsa **Ctrl + número**. Después selecciona el mismo número en Auralis. La recarga usa los recursos de la partida y la instalación de tecnologías requiere los planos, módulos o materiales correspondientes. Estas acciones se realizan en la partida abierta sin crear un guardado manual. [Atajos del menú rápido](https://www.nomanssky.com/2018/09/development-update-1-59/)

**Pulsar en el juego** devuelve el foco e indica la tecla. **Enviar desde el panel** usa las pulsaciones de Windows. **Mando Xbox virtual** usa un controlador ViGEmBus instalado en el equipo y muestra el panel sin activarlo. Pulsa **Conectar mando**. Usa la palanca izquierda para colocar el cursor y la cruceta para navegar por los menús o desplazar la cuadrícula de tecnología. **A** se mantiene presionado para las confirmaciones del juego. [ViGEmBus](https://github.com/nefarius/ViGEmBus)

Para usar el mando sin hacer clic en el panel, mantén el juego al frente y pulsa **Ctrl + Mayús** junto con la tecla que aparece junto a cada control. **F1** abre el menú rápido, **F2** abre el inventario y **F12** alterna entre la cruceta y las palancas. Estos atajos se liberan al ocultar el panel.

En la Anomalía, cuando el menú rápido abre sobre **Recargar equipamiento**, pulsa enseguida el atajo de **↑** en modo **Cruceta** para elegir un módulo. Para cambiar de nave, pulsa primero **←** hasta **Llamar vehículos**, entra con **↑** y elige **Cambiar de nave atracada**. Usa **A** para confirmar la batería o la nave que muestra el juego.

En la compilación de desarrollo, selecciona **Caminar** para desplazarte a pie con pulsos más largos. **Palanca izq.** permite hacer ajustes cortos en inventarios y **Palanca der.** gira la cámara.

La fila **Guardado** abre los editores de semillas, naves, corbetas y carguero. Para personalizar durante la partida usa el taller de corbetas en una estación o el Control de mejoras en el puente del carguero. El Fabricador estelar permite construir naves nuevas con piezas compatibles. [Taller de corbetas](https://www.nomanssky.com/voyagers-update/) · [Personalización de cargueros](https://www.nomanssky.com/endurance-update/) · [Fabricador estelar](https://www.nomanssky.com/orbitals-update/)

## Respaldos y guardado

Al iniciar, Auralis crea un respaldo de los perfiles recientes y del perfil único de Steam si lo detecta. Al abrir un guardado real también crea un respaldo antes de habilitar la edición. En un perfil de PC, el respaldo incluye la cuenta, las partidas y sus metadatos asociados como archivos originales. Puedes encontrar los respaldos en **Configuración → Abrir respaldos**.

Los formularios actualizan primero un borrador. **Guardar copia JSON** conserva la precisión de los identificadores numéricos. **Aplicar al archivo** escribe en los orígenes JSON compatibles y en los HG independientes, tanto de texto como comprimidos con LZ4. Antes de aplicar se verifica que el origen sigue igual y se respalda su contenido. Los perfiles HG con archivos `mf_` asociados se consultan y editan mediante un borrador exportable a JSON.

## Mejorar la flota y los asentamientos

En **Naves → Añadir nave rara**, elige el diseño y una nave base compatible. **Añadir al hangar** ocupa una plaza libre y conserva el equipo tecnológico de la base en la nave nueva, con el cargamento vacío. La lista incluye Golden Vector, Horizon Vector NX, Golden Rasamama S36 y otras naves de expedición. **Aplicar apariencia** cambia el diseño de una nave compatible y conserva su nombre, clase e inventario. Las bonificaciones base se editan en la ficha de la nave. [Expedición inaugural](https://www.nomanssky.com/expeditions-update/) · [Horizon Vector NX](https://www.nomanssky.com/waypoint-update/) · [Expedición 23](https://www.nomanssky.com/2026/09/expedition-twenty-three-our-journey-continues/)

En **Tecnologías**, elige un inventario y pulsa una casilla disponible para supercargarla. Pulsa una casilla añadida para retirar la supercarga. Auralis registra las añadidas por el editor al guardar una revisión y bloquea las ya existentes cuando detecta un guardado nuevo. El catálogo permite añadir planos al guardado para construirlos luego con los materiales del juego. [Ranuras supercargadas](https://www.nomanssky.com/2022/10/waypoint-patch-4-05/)

En **Asentamientos** aparecen las poblaciones vinculadas al registro local del supervisor. Cambia sus valores económicos y de población desde la ficha. El juego toma sus decisiones, obras y mejoras de edificios a partir del estado de cada asentamiento. [Actualización Beacon](https://www.nomanssky.com/beacon-update/)

## Verificar recompensas en el juego

Abre la cuenta y la partida del mismo perfil en Auralis. **Recompensas** distingue los premios registrados, los reclamados en esa partida y los añadidos al borrador. Dentro del juego, el Compañero de Síntesis de Mercurio de la Anomalía Espacial muestra las recompensas disponibles de Twitch y de expediciones. El estado **En borrador** corresponde a una edición pendiente del editor. [Canje de Twitch Drops en No Man’s Sky](https://cloud.nomanssky.com/twitch)

## Comparar semillas

**Módulos → Guardar en el banco** registra la familia y la semilla de una mejora instalada. **Guardar todos en el banco** incluye los módulos de los contextos de la partida abierta. **Banco de semillas → Importar lista de semillas** acepta archivos de texto con familias y valores de semilla. La importación conserva la atribución, las notas y la precisión de las estadísticas incluidas. El banco combina las entradas por familia y semilla y conserva las mediciones que ya registraste.

El comparador cruza estadísticas de la misma familia con la misma unidad y preferencia de mejora. Los módulos de una partida aportan su semilla. Puedes añadir sus bonificaciones al banco tras consultarlas en el juego o usar las tablas de Pi.

La fuente **Tablas de Pi** descarga y guarda localmente la tabla pública de la familia seleccionada. Esa referencia incluye datos hasta la versión 6.02. La puntuación comparable resume el conjunto de bonificaciones. Puedes usar el desglose cuando te interese una estadística concreta y registrar las mediciones de tu versión del juego. [Tablas de zencq/Pi](https://github.com/zencq/Pi)

## Administrar mods

En **Mods**, elige la carpeta de instalación que contiene `Binaries/NMS.exe` y `GAMEDATA/PCBANKS`. Auralis despliega los recursos como una carpeta por mod en `GAMEDATA/MODS`, el formato de Worlds Part II y versiones posteriores. Puedes instalar un ZIP de un solo mod o seleccionar su carpeta extraída. Para paquetes antiguos PAK, busca la edición moderna publicada por el autor del mod.

Si el juego tiene la carga global desactivada, **Habilitar carga** respalda y actualiza `Binaries/SETTINGS/GCMODSETTINGS.MXML`. Desactivar o desinstalar retira la carpeta de `MODS`. Las copias recuperables quedan en `GAMEDATA/.auralis-nms`. **Recuperar** devuelve el mod en estado desactivado para que puedas decidir cuándo usarlo. Las operaciones de escritura se hacen con el juego cerrado.

## Actualizar el catálogo

El catálogo de lanzamiento usa como referencia el parche **7.16**. **Configuración → Importar catálogo** acepta un catálogo Auralis de esquema 1 o un `Rewards.json` extraído para la nueva versión del juego. Indica la versión al importar un `Rewards.json`. Ese formato actualiza las recompensas. El catálogo de esquema 1 también transporta las piezas de fabricación, los módulos de corbeta y las semillas.

Para preparar un catálogo distribuible desde las tablas JSON de una nueva compilación, usa el script de este repositorio. Los dos últimos argumentos son opcionales. Usa un nombre nuevo para la salida. Comprueba el resultado antes de incorporarlo como `app/catalog/default.json` en una versión de Auralis.

```powershell
npm run catalog:build -- 7.16 Rewards.json catalogo-7.16.json "Ship Customisation.json" Corvette.json
```

Si un parche cambia la estructura de los guardados, verifica las claves de `app/catalog/fields.json` y los contratos en `app/core/save.cjs` y `app/core/fleet.cjs` con una copia representativa. [Historial oficial de parches](https://www.nomanssky.com/release-log/)

## Desarrollo en Windows

Requiere Node.js 22.12 o posterior y .NET Framework 4.8 de 64 bits. Al compilar por primera vez se obtiene de NuGet la versión fijada del cliente de ViGEm. Desde el proyecto puedes iniciar la interfaz, verificar el núcleo, ejecutar la prueba de escritorio y generar la carpeta portátil `dist/Auralis NMS-win32-x64`.

```powershell
npm ci
npm start
npm test
npm run test:desktop
npm run package:win
```

La verificación incluida usa guardados de ejemplo y una instalación de mods de prueba. La referencia de los formatos y la procedencia de los datos están en [NOTICE.md](NOTICE.md).
