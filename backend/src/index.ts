import { app } from "./app";
import { config } from "./config";

app.listen(config.PORT, () => {
  console.log(`IronDesk API escuchando en http://localhost:${config.PORT}`);
});
