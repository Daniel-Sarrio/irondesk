# Desarrollo local

Guía completa para levantar IronDesk en tu ordenador. Volver al [README](../README.md).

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
