// Local config plugins, native modules and patched native dependencies ship in the binary.
module.exports = {
  extraSources: ['plugins', 'modules', '../../patches'].map(filePath => ({
    type: 'dir', filePath, reasons: ['graneaNativeCode'],
  })),
};
