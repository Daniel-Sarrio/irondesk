# IronDesk

Panel de administración para gimnasios de barrio. Sustituye al cuaderno y las fichas de papel: quién se ha dado de alta, en qué plan, cuándo caduca, quién ha pagado y a quién hay que avisar.

## Qué incluye la primera versión

- **Hoy**: resumen del día, clientes que caducan en los próximos 7 días (con su teléfono) y cobros pendientes.
- **Clientes**: alta, búsqueda por nombre, teléfono, DNI o nº de socio, ficha completa, baja y borrado definitivo (derecho de supresión del RGPD).
- **Planes**: crear, editar, desactivar y borrar las cuotas del gimnasio.
- **Membresías**: al asignar un plan se calcula la fecha de caducidad; si el cliente renueva antes de tiempo, no pierde días.
- **Pagos**: cobrados y pendientes, con forma de pago. Se pueden registrar al asignar el plan o por separado. Gráfico de lo ingresado cada mes, separando cuotas y ventas de productos.
- **Productos**: inventario del gimnasio con imágenes. Cada producto puede tener variaciones (tamaños, sabores) con su propio precio, stock y aviso de poco stock. Historial de cada cambio de stock (ventas, mercancía recibida y recuentos).
- **Ventas**: lo que se vende en recepción. Al vender baja el stock y el importe suma a la caja del día y a los ingresos del mes. Cada venta tiene su ticket (factura simplificada) con numeración correlativa por año y desglose del IVA, listo para imprimir.
- **Devoluciones**: se puede devolver una parte de una venta o toda (anularla), siempre con un motivo. Las unidades vuelven al stock y el dinero se resta de la caja del día de la devolución, con su ticket rectificativo.
- **Caja**: lo ingresado cada día por forma de pago (efectivo, tarjeta, transferencia), separando cuotas y productos, con la lista de movimientos. Entradas y salidas de efectivo (cambio, pagos a proveedores, retiradas) y **cierre de caja**: fondo inicial, efectivo esperado, contado, diferencia y lo que se deja para el día siguiente. Un día cerrado ya no admite cambios (se puede reabrir).
- **Ajustes**: nombre, razón social, NIF y dirección del gimnasio, que salen en los tickets.
- **Acceso**: inicio de sesión de administrador con cookie segura.

### Próximas mejoras

- Importar clientes desde un archivo CSV.
- Avisos de caducidad por email.
- Configuración del perfil del administrador.
- Planes de entrenamiento y seguimiento del progreso de cada cliente.

## Tecnologías

| Parte | Tecnología |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express 5, TypeScript, Zod para validar datos |
| Base de datos | PostgreSQL 16 con Prisma |
| Sesión | Cookie `httpOnly` con JWT, contraseñas con bcrypt, `helmet` y límite de intentos de login |
| Desarrollo | Docker Compose solo para la base de datos |

## Requisitos

- Node.js 20.6 o superior (se recomienda la 22)
- Docker Desktop abierto y funcionando

## Puesta en marcha

**1. Base de datos** (desde la carpeta raíz)

```bash
docker compose up -d --wait
```

**2. Backend** (en otra terminal)

```bash
cd backend
cp .env.example .env        # y cambia JWT_SECRET y la contraseña del administrador
npm install
npm run db:migrate -- --name init   # crea las tablas
npm run db:seed                     # crea el administrador y unos planes de ejemplo
npm run db:seed:demo                # opcional: 40 clientes FALSOS, 3 productos y unas ventas para probar
npm run dev                         # http://localhost:4100/api/health
```

**3. Frontend** (en otra terminal)

```bash
cd frontend
npm install                         # si cambiaste el puerto del backend: cp .env.example .env.local
npm run dev                         # http://localhost:3000
```

Entra con el `ADMIN_EMAIL` y el `ADMIN_PASSWORD` que pusiste en `backend/.env`.

## Docker con PostgreSQL: cómo funciona

Docker solo se usa para la **base de datos**. El backend y el frontend se ejecutan con `npm` en tu ordenador, así que el código se recarga al instante.

### Qué hace el `docker-compose.yml`

```yaml
name: irondesk            # aísla este proyecto de los demás
services:
  db:
    image: postgres:16
    container_name: irondesk-db
    ports:
      - "5433:5432"       # puerto-de-tu-pc : puerto-dentro-del-contenedor
    volumes:
      - irondesk_pgdata:/var/lib/postgresql/data   # aquí viven los datos
```

### Convivir con tus otros proyectos

Cada proyecto con Docker necesita tres cosas propias para no pisarse:

1. **Un nombre de proyecto** (`name:`). Con él, los contenedores, la red y los volúmenes de IronDesk no se mezclan con los de otros `docker-compose`.
2. **Un puerto propio en tu ordenador.** Solo un programa puede usar un puerto a la vez. PostgreSQL usa por defecto el 5432, así que IronDesk expone el **5433**. Si otro proyecto ya usa el 5433, cambia el número de la izquierda en `docker-compose.yml` (por ejemplo `"5434:5432"`) y el mismo número en `DATABASE_URL`. Para ver qué puertos tienes ocupados: `docker ps`.
3. **Un volumen propio** (`irondesk_pgdata`). Es donde se guardan los datos, separados de los de otros proyectos.

El puerto de la derecha (`:5432`) es el de dentro del contenedor y no se toca nunca.

### La cadena de conexión

```
postgresql://irondesk:irondesk@localhost:5433/irondesk
             usuario  contraseña  host    puerto  base de datos
```

Desde tu ordenador (el backend con `npm run dev`) el host es `localhost` y el puerto `5433`. Si algún día el backend también va en un contenedor, ahí el host sería `db` y el puerto `5432`.

### Comandos del día a día

Se ejecutan desde la carpeta donde está `docker-compose.yml`.

| Quiero... | Comando |
|---|---|
| Levantar la base de datos | `docker compose up -d --wait` |
| Ver si está en marcha | `docker compose ps` |
| Ver los mensajes del servidor | `docker compose logs -f db` |
| Pararla sin perder datos | `docker compose stop` |
| Quitar el contenedor (los datos se conservan) | `docker compose down` |
| Borrar todo, **incluidos los datos** | `docker compose down -v` |
| Abrir una consola SQL | `docker compose exec db psql -U irondesk -d irondesk` |

### Verla en pgAdmin

Crea un servidor nuevo con estos datos: host `localhost`, puerto `5433`, base de datos `irondesk`, usuario `irondesk` y contraseña `irondesk`.

### Verla en Docker Desktop

Aparece un grupo llamado **irondesk** con el contenedor `irondesk-db`. Desde ahí puedes pararlo e iniciarlo con los botones. En la pestaña *Volumes* verás `irondesk_pgdata`.

### Problemas típicos

- **`Cannot connect to the Docker daemon`**: abre Docker Desktop y espera a que arranque.
- **`port is already allocated`**: otro programa usa el 5433. Cambia el puerto como se explica arriba.
- **`Can't reach database server` (error P1001)**: la base no está levantada (`docker compose ps`) o el puerto de `DATABASE_URL` no coincide con el del compose.
- **`password authentication failed`**: el volumen se creó antes con otras credenciales. Si no te importan los datos, ejecuta `docker compose down -v` y vuelve a levantarla.

### Si prefieres tu PostgreSQL local con pgAdmin

No necesitas Docker para desarrollar. Crea una base de datos llamada `irondesk` en pgAdmin y pon en `backend/.env` tu usuario, contraseña y puerto de siempre:

```
DATABASE_URL="postgresql://postgres:TU_CONTRASEÑA@localhost:5432/irondesk"
```

## Cómo funciona por dentro

- **Sin CORS.** El navegador llama a `/api/...` en el mismo dominio que el frontend y Next.js reenvía esas peticiones al backend (`rewrites` en `frontend/next.config.ts`). Así la cookie de sesión es del mismo origen.
- **El estado de un cliente se calcula.** En la base de datos solo se guarda si está de baja. Que esté activo, por caducar o caducado depende de la fecha de fin de su última membresía.
- **Fechas de membresías.** Una membresía cubre desde el día de inicio hasta el de fin, ambos incluidos: un plan de 30 días que empieza el día 1 termina el día 30. Se guardan como días de calendario (00:00 UTC), sin depender de la zona horaria del servidor.
- **Dinero.** Los importes son `Decimal` en PostgreSQL, nunca `float`. Los totales (del día, del mes) no se guardan en ninguna tabla: se calculan siempre a partir de los pagos cobrados, las ventas y las devoluciones, con una única función (`backend/src/utils/income.ts`) que usan el gráfico de Pagos, el «cobrado este mes» de Hoy y la Caja. Los días y los meses se cuentan en la hora de Madrid.
- **Ventas seguras.** Cada venta se guarda en una transacción: o se guarda todo (venta, líneas, stock y movimientos) o nada. El precio sale de la base de datos, no del navegador, y el stock se baja con una condición (`stock >= cantidad`), así que dos ventas a la vez de la última unidad nunca dejan el stock en negativo: la segunda recibe un aviso. Cada línea guarda una copia del nombre, del precio y del IVA, para que cambiar un producto no altere el historial.
- **El pasado no cambia.** Una venta cuenta siempre el día en que se hizo; si después se devuelve algo, la devolución resta el día en que se hace. Con la caja de un día cerrada no se puede registrar ni cambiar nada que mueva dinero ese día (cobros, ventas, devoluciones, entradas y salidas de efectivo, deshacer o borrar cobros): la comprobación está en un solo sitio, `backend/src/utils/cash.ts`.
- **Tickets e IVA.** Los precios llevan el IVA incluido. Cada producto tiene su tipo (21, 10, 4 o 0 %) y el ticket desglosa base y cuota por tipo. Las ventas se numeran `T2026-000001` y las devoluciones `R2026-000001`, sin huecos: el contador sube dentro de la misma transacción que la venta. Para que el ticket valga como factura simplificada hay que rellenar la razón social y el NIF en Ajustes. Consulta con tu gestoría el IVA de cada producto.
- **Productos con ventas no se borran**, se desactivan (como los planes). Sin ventas, se borran junto con sus imágenes.
- **Imágenes de productos.** Se suben con `multer` (solo JPEG, PNG o WEBP, máximo 3 MB, comprobando los primeros bytes del archivo y no solo la extensión) y se guardan en `backend/uploads/products/` con un nombre aleatorio. En la base de datos solo va el nombre del archivo. Se sirven en `/api/uploads/products/...`, solo con la sesión iniciada. La carpeta `backend/uploads` no se sube a git.
- **El frontend usa webpack, no Turbopack.** Turbopack necesita un binario nativo de Next.js que el *Control inteligente de aplicaciones* de Windows bloquea. Por eso `npm run dev` y `npm run build` llevan `--webpack`, y Tailwind se procesa con PostCSS (`frontend/postcss.config.mjs`).

## Estructura

```
irondesk/
├── docker-compose.yml        PostgreSQL para desarrollo
├── backend/
│   ├── prisma/               esquema de la base de datos y seed
│   ├── src/
│   │   ├── routes/           auth, clients, plans, memberships, payments, dashboard,
│   │   │                     products, variants, sales, cash, settings
│   │   ├── middleware/       sesión y manejo de errores
│   │   └── utils/            fechas, membresías, ingresos, ventas, stock, imágenes y validación
│   └── uploads/              imágenes de los productos (no va a git)
└── frontend/
    └── src/
        ├── app/              pantallas (login y panel)
        ├── components/       interfaz reutilizable y formularios
        └── lib/              llamadas a la API, formatos y tipos
```

## Antes de usarlo en un gimnasio real

- Desplegar en un servidor de la UE con HTTPS, y **sin exponer el puerto de la base de datos**.
- Copias de seguridad automáticas de PostgreSQL guardadas fuera del servidor, probando a restaurarlas.
- La carpeta `backend/uploads` (imágenes de los productos) debe estar en un **volumen persistente** (si el backend va en un contenedor, que no se pierda al recrearlo) y entrar en las **mismas copias de seguridad** que la base de datos: la base de datos solo guarda el nombre de cada imagen.
- Cambiar `JWT_SECRET` y todas las contraseñas de ejemplo.
- RGPD: política de privacidad, contrato de encargado del tratamiento con el gimnasio y consentimiento firmado de cada cliente (la ficha ya lo registra).
- No usar nunca datos reales de clientes en demos ni en el repositorio.

## Licencia

© 2026 Daniel Sarrio. **Todos los derechos reservados.** El código se publica solo como muestra de trabajo: puedes verlo, pero no usarlo, copiarlo ni modificarlo sin permiso. Consulta [LICENSE](LICENSE).
