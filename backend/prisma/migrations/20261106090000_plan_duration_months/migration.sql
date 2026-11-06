-- La duración de un plan pasa de "días" a "número + unidad" (días o meses de
-- calendario), para que una cuota mensual se renueve el mismo día de cada mes.

-- CreateEnum
CREATE TYPE "DurationUnit" AS ENUM ('DAYS', 'MONTHS');

-- Se renombra la columna (no se borra) para no perder las duraciones guardadas
ALTER TABLE "Plan" RENAME COLUMN "durationDays" TO "duration";
ALTER TABLE "Plan" ADD COLUMN "durationUnit" "DurationUnit" NOT NULL DEFAULT 'DAYS';

-- Los planes de 30, 90, 180 y 365 días pasan a 1, 3, 6 y 12 meses de calendario.
-- Los demás (bonos de días) se quedan en días. Las fechas de los periodos ya
-- asignados no cambian: los meses se aplican a partir de los periodos nuevos.
UPDATE "Plan"
SET "durationUnit" = 'MONTHS',
    "duration" = CASE "duration" WHEN 30 THEN 1 WHEN 90 THEN 3 WHEN 180 THEN 6 WHEN 365 THEN 12 END
WHERE "duration" IN (30, 90, 180, 365);
