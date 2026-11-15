/*
 * ZERO HOUR - CIS045-3 Distributed Service Architectures
 * Author: D.U Galahitiyawa (2625078)
 *
 * AI DISCLOSURE: Much of this project was written with Claude (Anthropic)
 * assistance. I reviewed, tested and understand all code in it.
 */

const { createApp } = require("./src/app");
const config = require("./src/config");

createApp().listen(config.PORT, () => {
  console.log(`ZERO HOUR running at http://localhost:${config.PORT}`);
});
