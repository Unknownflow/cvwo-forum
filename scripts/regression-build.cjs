// CRA normally reads frontend/.env*. Regression builds deliberately do not.
const path = require("node:path");
const frontend = path.resolve(__dirname, "../frontend");
process.chdir(frontend);
const dotenv = require(require.resolve("dotenv", { paths: [frontend] }));
dotenv.config = () => ({ parsed: {} });
require(require.resolve("react-scripts/scripts/build", { paths: [frontend] }));
