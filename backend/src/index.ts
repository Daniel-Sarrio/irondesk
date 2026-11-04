import { app } from "./app";
import { config } from "./config";
import { scheduleRenewals } from "./utils/renewals";

app.listen(config.PORT, () => {
  console.log(`IronDesk API escuchando en http://localhost:${config.PORT}`);
  scheduleRenewals(); // cuotas recurrentes: al arrancar y luego cada hora
});
