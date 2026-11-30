# IronDesk

**Panel de gestión para gimnasios de barrio: socios, cuotas, cobros, tienda y caja en un solo sitio.**

![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)

![Pantalla «Hoy» de IronDesk](docs/capturas/hoy.png)

> Todos los datos de las capturas son ficticios, generados con el seed de demostración.

---

## El problema

Muchos gimnasios pequeños se siguen llevando con un cuaderno, fichas de papel y una hoja de cálculo. El resultado se repite:

- **Nadie sabe a quién le caduca la cuota** hasta que el cliente deja de venir, y se pierden renovaciones.
- **Los cobros pendientes se olvidan**, porque están apuntados en un papel o en la memoria de quien estaba en recepción.
- **Lo que se vende en el mostrador** (batidos, creatina, shakers) no descuenta stock ni deja un ticket válido.
- **Cuadrar la caja al final del día** es contar billetes y hacer cuentas a mano, sin saber cuánto debería haber.
- **Los datos de los socios** (DNI, teléfono, salud) están en papel, sin control y sin cumplir el RGPD.

Las soluciones comerciales suelen estar pensadas para cadenas: son caras, complejas y traen muchas funciones que un gimnasio de barrio no usa.

## La solución

IronDesk es un panel web para el administrador del gimnasio que responde de un vistazo a las preguntas del día a día: **quién tiene la cuota vigente, a quién hay que avisar, quién debe dinero, qué hay que reponer y cuánto debería haber en la caja.**

| Módulo | Qué resuelve |
|---|---|
| **Hoy** | Resumen del día: socios con plan vigente y caducado, cuotas que caducan en 7 días (con el teléfono para avisar), cobros pendientes y productos con poco stock. |
| **Clientes** | Alta, búsqueda por nombre, teléfono, DNI o nº de socio, ficha completa, baja y borrado definitivo (derecho de supresión del RGPD). |
| **Planes y membresías** | Cuotas del gimnasio con su duración. Al asignar un plan se calcula la caducidad, y si el cliente renueva antes de tiempo no pierde días. |
| **Pagos** | Cobrados y pendientes, con forma de pago, gráfico de ingresos por mes (cuotas y productos) y exportación a Excel. |
| **Productos** | Inventario con imágenes, variaciones (tamaño, sabor) con precio y stock propios, aviso de poco stock e historial de cada movimiento. |
| **Ventas y devoluciones** | Venta en recepción que descuenta stock y genera un ticket (factura simplificada) con numeración correlativa y desglose de IVA. Devoluciones parciales o totales con ticket rectificativo. |
| **Caja** | Ingresos de cada día por forma de pago, entradas y salidas de efectivo y cierre de caja con fondo inicial, efectivo esperado, contado y diferencia. |
| **Ajustes** | Datos fiscales del gimnasio que aparecen en los tickets. |

## Capturas

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/clientes.png" alt="Listado de clientes con su plan y estado"><br><sub><b>Clientes</b>: búsqueda, filtros por estado y caducidad de cada socio.</sub></td>
    <td width="50%"><img src="docs/capturas/pagos.png" alt="Pagos con gráfico de ingresos por mes"><br><sub><b>Pagos</b>: ingresos por mes separando cuotas y productos.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/ventas.png" alt="Historial de ventas con tickets y devoluciones"><br><sub><b>Ventas</b>: cada venta con su ticket numerado y opción de devolver.</sub></td>
    <td><img src="docs/capturas/caja.png" alt="Caja del día y cierre"><br><sub><b>Caja</b>: ingresos por forma de pago, efectivo y cierre del día.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/productos.png" alt="Inventario de productos"><br><sub><b>Productos</b>: inventario con variaciones y avisos de stock.</sub></td>
    <td><img src="docs/capturas/planes.png" alt="Planes del gimnasio"><br><sub><b>Planes</b>: las cuotas que ofrece el gimnasio.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/ajustes.png" alt="Ajustes con los datos fiscales del gimnasio"><br><sub><b>Ajustes</b>: datos fiscales que salen en los tickets.</sub></td>
    <td></td>
  </tr>
</table>

## Stack tecnológico

| Capa | Tecnología | Para qué |
|---|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript | Interfaz del panel y proxy de la API |
| **Estilos** | Tailwind CSS 4, IBM Plex Sans y Mono | Diseño sobrio tipo libro de cuentas, cifras en monoespaciada |
| **Gráficos y exportación** | Recharts, write-excel-file | Gráfico de ingresos y exportación de pagos a Excel |
| **Backend** | Node.js, Express 5, TypeScript | API REST |
| **Validación** | Zod | Validar cada petición en la entrada de la API |
| **Base de datos** | PostgreSQL 16, Prisma ORM | Modelo relacional, migraciones y transacciones |
| **Seguridad** | JWT en cookie `httpOnly`, bcrypt, Helmet, express-rate-limit | Sesión, contraseñas, cabeceras y límite de intentos de login |
| **Archivos** | Multer | Subida de imágenes de productos |
| **Tests** | `node:test` con tsx | 135 tests sobre fechas, dinero, caja, ventas, tickets y RGPD |
| **Entorno** | Docker Compose | PostgreSQL aislado para desarrollo |

## Decisiones técnicas

### Arquitectura

**Frontend y backend separados, sin CORS.** El navegador solo habla con Next.js, que reenvía `/api/...` al backend Express (`rewrites` en [`next.config.ts`](frontend/next.config.ts)). La cookie de sesión es del mismo origen, así que puede ser `httpOnly` y `SameSite` sin configurar CORS ni exponer el token a JavaScript.

**Express en lugar de las API routes de Next.js.** La lógica de negocio (dinero, stock, caja) vive en un backend independiente y probado por su cuenta. El frontend se puede cambiar sin tocar las reglas.

### Dinero

**Importes como `Decimal`, nunca `float`.** En PostgreSQL y en el código. `0,1 + 0,2` tiene que dar `0,30 €`.

**Los totales no se guardan, se calculan.** Ni el «cobrado este mes» ni el total de la caja están en una tabla: salen siempre de los pagos, las ventas y las devoluciones, con una única función ([`income.ts`](backend/src/utils/income.ts)) que usan el gráfico de Pagos, la pantalla Hoy y la Caja. Así las tres pantallas no pueden dar cifras distintas.

**El pasado no cambia.** Una venta cuenta el día en que se hizo y una devolución resta el día en que se hace. Con la caja de un día cerrada no se puede registrar ni modificar nada que mueva dinero ese día. La comprobación está en un solo sitio ([`cash.ts`](backend/src/utils/cash.ts)).

### Ventas, stock y tickets

**Cada venta es una transacción.** Se guarda todo (venta, líneas, stock y movimientos) o nada. El precio sale de la base de datos, nunca del navegador.

**Sin stock negativo con ventas simultáneas.** El stock se descuenta con una condición (`stock >= cantidad`) en la misma sentencia, así que si dos personas venden la última unidad a la vez, la segunda recibe un aviso en lugar de dejar el stock en −1.

**Numeración de tickets sin huecos.** Las ventas se numeran `T2026-000001` y las devoluciones `R2026-000001`. El contador sube dentro de la transacción de la venta: si la venta falla, el número no se consume, como exige una factura simplificada.

**Las líneas guardan una copia del producto.** Nombre, precio e IVA se copian al vender, así que cambiar un producto no altera tickets antiguos.

**Lo que tiene historial no se borra, se desactiva.** Productos y planes con ventas se desactivan para conservar el historial.

### Fechas

**El estado del cliente se calcula.** En la base de datos solo se guarda si está de baja. Que esté activo, por caducar o caducado se deduce de la fecha de fin de su última membresía, así que nunca queda un estado desactualizado.

**Días de calendario, no instantes.** Las membresías se guardan como días (00:00 UTC), ambos extremos incluidos, sin depender de la zona horaria del servidor. Los días y meses de ingresos se cuentan en hora de Madrid.

### Seguridad y privacidad

- **Validación con Zod** en cada ruta antes de tocar la base de datos.
- **Contraseñas con bcrypt**, sesión en cookie `httpOnly` y límite de intentos de login.
- **Imágenes verificadas por contenido**: solo JPEG, PNG o WEBP de hasta 3 MB, comprobando los primeros bytes del archivo y no la extensión. Se guardan con nombre aleatorio y solo se sirven con sesión iniciada.
- **RGPD desde el diseño**: registro del consentimiento en la ficha y borrado definitivo de un cliente y sus datos (derecho de supresión).

### Interfaz

**Pensada para recepción, no para impresionar.** Estilo sobrio de libro de cuentas: tablas densas, cifras en tipografía monoespaciada para que las columnas cuadren y color solo para estados (activo, caducado, pendiente). Todo el texto está en español de España, con formato de fecha y moneda local.

## Tests

```bash
cd backend && npm test     # necesita PostgreSQL en marcha
cd frontend && npm test
```

Cubren las reglas donde un error cuesta dinero o datos: cálculo de caducidades y renovaciones, totales de ingresos, cierre de caja, ventas concurrentes, numeración de tickets, devoluciones, búsqueda y borrado RGPD.

## Puesta en marcha

Requisitos: Node.js 22 y Docker Desktop.

```bash
docker compose up -d --wait            # PostgreSQL

cd backend
cp .env.example .env                   # cambia JWT_SECRET y la contraseña del administrador
npm install
npm run db:migrate -- --name init
npm run db:seed                        # administrador y planes de ejemplo
npm run db:seed:demo                   # opcional: datos ficticios para probar
npm run dev                            # http://localhost:4100

cd ../frontend
npm install
npm run dev                            # http://localhost:3000
```

La guía completa (Docker, puertos, pgAdmin y problemas típicos) está en [`docs/desarrollo.md`](docs/desarrollo.md).

## Estructura

```
irondesk/
├── docker-compose.yml        PostgreSQL para desarrollo
├── docs/                     guía de desarrollo y capturas
├── backend/
│   ├── prisma/               esquema, migraciones y seed
│   ├── src/
│   │   ├── routes/           auth, clients, plans, memberships, payments, dashboard,
│   │   │                     products, variants, sales, cash, settings
│   │   ├── middleware/       sesión y manejo de errores
│   │   └── utils/            fechas, membresías, ingresos, ventas, stock, imágenes y validación
│   └── test/
└── frontend/
    └── src/
        ├── app/              pantallas (login y panel)
        ├── components/       interfaz reutilizable y formularios
        └── lib/              llamadas a la API, formatos y tipos
```

## Próximos pasos

- Importar clientes desde CSV.
- Avisos de caducidad por email.
- Perfil del administrador.
- Planes de entrenamiento y seguimiento del progreso de cada cliente.
- Despliegue en un servidor de la UE con HTTPS, copias de seguridad automáticas y volumen persistente para las imágenes.

## Autor

**Daniel Sarrio** · [GitHub](https://github.com/Daniel-Sarrio)

## Licencia

© 2026 Daniel Sarrio. **Todos los derechos reservados.** El código se publica solo como muestra de trabajo: puedes verlo, pero no usarlo, copiarlo ni modificarlo sin permiso. Consulta [LICENSE](LICENSE).
