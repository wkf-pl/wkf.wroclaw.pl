using '../main.bicep'

param environmentName = 'staging'
param publicLaunchEnabled = false
param imageReference = readEnvironmentVariable('IMAGE_REFERENCE')
param payloadSecret = readEnvironmentVariable('PAYLOAD_SECRET')
param postgresAdministratorPassword = readEnvironmentVariable('POSTGRES_ADMIN_PASSWORD')
param postgresSkuName = 'Standard_B1ms'
param postgresSkuTier = 'Burstable'
param postgresBackupRetentionDays = 7
param postgresMaxLocksPerTransaction = 256
param minimumReplicas = 0
param maximumReplicas = 1
param monthlyBudgetAmount = 50
param budgetStartDate = '2026-09-01'

param smtpFromAddress = 'wkf-staging@forseti.usermd.net'
param smtpFromName = 'WKF Online (staging)'
param smtpHost = 'mail47.mydevil.net'
param smtpPort = 465
param smtpSecure = true
param smtpUser = 'wkf-staging@forseti.usermd.net'
param smtpPassword = readEnvironmentVariable('SMTP_PASSWORD')

param enableEntraAuthentication = false
