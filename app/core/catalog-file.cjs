const { readBounded } = require('./files.cjs');
const { parseCatalog, MAX_CATALOG_BYTES } = require('./catalog.cjs');

async function loadCatalog(file, current, version) {
  return parseCatalog((await readBounded(file, MAX_CATALOG_BYTES)).toString('utf8'), current, version);
}

module.exports = { loadCatalog };
