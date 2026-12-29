# Auralis NMS

Editor de guardados y gestor de mods para No Man’s Sky en Windows, desarrollado bajo el nombre de **OscarD0823**.

## Abrir el hangar

Ejecuta **Auralis NMS.exe** desde la carpeta de la compilación portátil. Sus archivos de la misma carpeta forman parte de la aplicación. En **Hangar → Ver demostración** puedes recorrer el editor con datos de ejemplo.

Para abrir tus archivos, usa **Buscar perfiles** o **Abrir guardado**. En Steam para PC, los perfiles suelen estar en `%APPDATA%\HelloGames\NMS`. Puedes cargar a la vez una partida y el archivo `accountdata.hg` de su cuenta. Si la partida contiene un contexto de expedición compatible, el selector del editor permite trabajar en ese contexto.

| Sección | Operaciones |
| --- | --- |
| Recompensas | Consultar qué premios están registrados en la cuenta y cuáles se reclamaron en la partida del mismo perfil. Preparar altas por separado, por expedición o en lote. El catálogo inicial contiene 435 drops y 293 entradas de las expediciones 1 a 23. |
| Naves | Editar nombre, clase y semilla. Usar variantes Calamar y Royal si ya tienes una nave de familia Exótica. Cambiar cabina, alas y demás piezas compatibles cuando la nave tiene datos de fabricación. |
| Corbetas | Editar las piezas de una corbeta existente, mover piezas en tres ejes e importar o exportar su plano. Las sustituciones de módulos se eligen dentro de la categoría de la pieza. La importación necesita una corbeta de destino ya construida. |
| Fragatas | Editar nombre, semilla, rasgos y estadísticas de las fragatas que pertenecen a la flota del carguero. |
| Módulos | Consultar y cambiar la semilla de las mejoras instaladas en el exotraje, las naves, las multiherramientas, el carguero y las exonaves. El editor conserva la posición y la familia del módulo. |
| Banco de semillas | Guardar semillas instaladas o ingresarlas manualmente. Comparar dos semillas de una familia con estadísticas observadas o una tabla de referencia de Pi. |
| Mods | Instalar ZIP o carpetas de recursos, activar y desactivar mods, desinstalarlos y recuperarlos. |

## Panel en vivo

Con Auralis y No Man’s Sky abiertos, pulsa **Ctrl + Mayús + F10** o el botón **En vivo** del editor. Si la pantalla completa exclusiva cubre el panel, selecciona el modo ventana sin bordes en el juego. Auralis detecta la instalación de Steam o usa la que selecciones en **Mods**.

| Control | Acción durante la partida |
| --- | --- |
| Recargar equipo | Abre el menú rápido. Con un atajo asignado, abre la opción de recarga de la tecnología que elegiste en el juego. |
| Instalar tecnología | Abre el inventario con **Tab**. Selecciona la tecnología disponible desde una casilla de equipo. |
| Invocar o cambiar nave | Abre el menú rápido. Con un atajo asignado, selecciona la opción de invocación de una nave propia. |

Para asignar un número, abre el menú rápido con **X**, resalta el comando de recarga o de nave y pulsa **Ctrl + número**. Después selecciona el mismo número en Auralis. La recarga usa los recursos de la partida y la instalación de tecnologías requiere los planos, módulos o materiales correspondientes. Estas acciones se realizan en la partida abierta sin crear un guardado manual. [Atajos del menú rápido](https://www.nomanssky.com/2018/09/development-update-1-59/)

Si el juego no recibe una pulsación del panel, usa la tecla indicada con el juego enfocado. El panel usa **X** y **Tab** como teclas predeterminadas.

Los accesos **Semillas en el editor** y **Naves en el editor** abren las secciones del guardado donde se pueden editar esos datos.

## Respaldos y guardado

Al iniciar, Auralis crea un respaldo de los perfiles recientes y del perfil único de Steam si lo detecta. Al abrir un guardado real también crea un respaldo antes de habilitar la edición. En un perfil de PC, el respaldo incluye la cuenta, las partidas y sus metadatos asociados como archivos originales. Puedes encontrar los respaldos en **Configuración → Abrir respaldos**.

Los formularios actualizan primero un borrador. **Guardar copia JSON** conserva la precisión de los identificadores numéricos. **Aplicar al archivo** escribe en los orígenes JSON compatibles y en los HG independientes, tanto de texto como comprimidos con LZ4. Antes de aplicar se verifica que el origen sigue igual y se respalda su contenido. Los perfiles HG con archivos `mf_` asociados se consultan y editan mediante un borrador exportable a JSON.

## Verificar recompensas en el juego

Abre la cuenta y la partida del mismo perfil en Auralis. **Recompensas** distingue los premios registrados, los reclamados en esa partida y los añadidos al borrador. Dentro del juego, el Compañero de Síntesis de Mercurio de la Anomalía Espacial muestra las recompensas disponibles de Twitch y de expediciones. El estado **En borrador** corresponde a una edición pendiente del editor. [Canje de Twitch Drops en No Man’s Sky](https://cloud.nomanssky.com/twitch)

## Comparar semillas

**Módulos → Guardar en el banco** registra la familia y la semilla de la mejora instalada. En **Banco de semillas** puedes añadir estadísticas medidas en el juego, sus unidades y si prefieres un valor mayor o menor. El comparador verifica que las dos semillas sean de la misma familia y permite comparar las mediciones que tengan la misma unidad y dirección de mejora.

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

Requiere Node.js 22.12 o posterior. Los comandos de inicio y empaquetado compilan el control de Windows con el compilador de .NET Framework 4.x de 64 bits. Desde el proyecto puedes iniciar la interfaz, verificar el núcleo, ejecutar la prueba de escritorio y generar la carpeta portátil `dist/Auralis NMS-win32-x64`.

```powershell
npm ci
npm start
npm test
npm run test:desktop
npm run package:win
```

La verificación incluida usa guardados de ejemplo y una instalación de mods de prueba. La referencia de los formatos y la procedencia de los datos están en [NOTICE.md](NOTICE.md).
