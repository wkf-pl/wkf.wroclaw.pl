targetScope = 'resourceGroup'

@description('Object ID of the service principal used by the prod-backup GitHub environment.')
param backupPrincipalId string

resource productionApp 'Microsoft.App/containerApps@2024-03-01' existing = {
  name: 'wkf-prod'
}

resource backupAppWriter 'Microsoft.Authorization/roleDefinitions@2022-04-01' = {
  name: guid(resourceGroup().id, 'wkf-production-backup-app-writer')
  properties: {
    roleName: 'WKF Production Backup Container App Writer'
    description: 'Allows the backup workflow to create its maintenance revision and update production ingress.'
    type: 'CustomRole'
    assignableScopes: [
      resourceGroup().id
    ]
    permissions: [
      {
        actions: [
          'Microsoft.App/containerApps/write'
        ]
        notActions: []
        dataActions: []
        notDataActions: []
      }
    ]
  }
}

resource backupAppWriterAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(productionApp.id, backupPrincipalId, backupAppWriter.id)
  scope: productionApp
  properties: {
    principalId: backupPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: backupAppWriter.id
  }
}
