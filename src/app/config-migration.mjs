// One-time reset explicitly requested for the provider fields shown in old builds.
// Preserve encrypted credentials/pairing; never reset values saved after this upgrade.
export function migrateProviderFields(config) {
  if(config.providerFieldsResetV110===true)return config;
  const next={...config,providerFieldsResetV110:true};
  if(config.endpoint || config.model)next.answerMode='google';
  delete next.endpoint;delete next.model;
  return next;
}
