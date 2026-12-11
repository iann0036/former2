const assert = require('assert').strict;
const fs = require('fs');
const path = require('path');
const vm = require('vm');

async function testAssociationIdentity() {
    const rows = [];
    const describeRequests = [];
    const documentName = 'AWS-RunShellScript';
    const associationIds = [
        '11111111-1111-1111-1111-111111111111',
        '22222222-2222-2222-2222-222222222222'
    ];
    const associations = associationIds.map(AssociationId => ({
        AssociationId,
        AssociationVersion: '1',
        Name: documentName
    }));
    associations.push({ Name: 'LegacyDocument', AssociationVersion: '1' });
    const scanResponses = {
        listDocuments: { DocumentIdentifiers: [] },
        describeParameters: { Parameters: [] },
        describePatchBaselines: { BaselineIdentities: [] },
        listAssociations: { Associations: associations },
        describeMaintenanceWindows: { WindowIdentities: [] },
        listResourceDataSync: { ResourceDataSyncItems: [] }
    };
    const noop = () => {};
    const context = vm.createContext({
        sections: [],
        service_mapping_functions: [],
        primaryFieldFormatter: noop,
        footerFormatter: noop,
        textFormatter: noop,
        tickFormatter: noop,
        blockUI: noop,
        unblockUI: noop,
        region: 'us-east-1',
        $: selector => ({
            deferredBootstrapTable(action, data) {
                if (selector.endsWith('-associations-datatable') && action === 'append') {
                    rows.push(...data);
                }
            }
        }),
        async sdkcall(service, operation, params) {
            assert.equal(service, 'SSM');
            if (operation === 'describeAssociation') {
                const key = params.AssociationId || params.Name;
                describeRequests.push(key);
                const association = associations.find(item => (item.AssociationId || item.Name) === key);
                assert.ok(association);
                return { AssociationDescription: association };
            }
            assert.ok(scanResponses[operation], operation);
            return scanResponses[operation];
        }
    });

    const source = path.join(__dirname, '../js/services/systemsmanager.js');
    vm.runInContext(fs.readFileSync(source, 'utf8'), context, { filename: source });
    await context.updateDatatableManagementAndGovernanceSystemsManager();

    const expectedIds = [...associationIds, 'LegacyDocument'];
    assert.deepEqual(describeRequests, expectedIds);
    assert.deepEqual(rows.map(row => row.name), [documentName, documentName, 'LegacyDocument']);
    assert.deepEqual(rows.map(row => row.f2id), expectedIds);
}

testAssociationIdentity().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
