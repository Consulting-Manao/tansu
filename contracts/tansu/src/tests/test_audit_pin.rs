use super::test_utils::{create_test_data, init_contract};
use crate::errors::ContractErrors;
use crate::types::{AttestationTarget, EvidenceKind};
use soroban_sdk::{String, testutils::Address as _};

const AUDITED: &str = "c1f4502a757e25c611f5a159bc1ab0eef64085adac6c68123dca66e87faffbc2";
const CHANGED: &str = "0000000000000000000000000000000000000000000000000000000000000001";
const REPORT: &str = "bafybeib6ioupho3p3pliusx7tgs7dvi6mpu2bwfhayj6w6ie44lo3vvc4i";

#[test]
fn an_audit_pins_one_wasm_hash_and_a_changed_hash_has_nothing() {
    let setup = create_test_data();
    let auditor = init_contract(&setup);
    let hash = String::from_str(&setup.env, AUDITED);
    let report = String::from_str(&setup.env, REPORT);
    let target = AttestationTarget::Evidence(EvidenceKind::Attestation, report.clone());

    setup.contract.set_evidence(
        &setup.grogu,
        &auditor,
        &hash,
        &EvidenceKind::Attestation,
        &report,
    );

    let pinned = setup
        .contract
        .get_evidence(&auditor, &hash, &EvidenceKind::Attestation);
    assert_eq!(pinned.len(), 1);
    assert_eq!(pinned.get(0).unwrap().cid, report);

    setup
        .contract
        .attest(&setup.grogu, &auditor, &hash, &target, &None);
    let one = setup
        .contract
        .get_attestation_finality(&auditor, &hash, &target);
    assert!(!one.is_final);

    setup
        .contract
        .attest(&setup.mando, &auditor, &hash, &target, &None);
    let two = setup
        .contract
        .get_attestation_finality(&auditor, &hash, &target);
    assert_eq!((two.attested, two.total, two.is_final), (2, 2, true));

    let changed = String::from_str(&setup.env, CHANGED);
    let none = setup
        .contract
        .get_evidence(&auditor, &changed, &EvidenceKind::Attestation);
    assert_eq!(none.len(), 0);
}

#[test]
fn only_the_auditors_own_maintainers_can_pin() {
    let setup = create_test_data();
    let auditor = init_contract(&setup);
    let stranger = soroban_sdk::Address::generate(&setup.env);
    let hash = String::from_str(&setup.env, AUDITED);
    let report = String::from_str(&setup.env, REPORT);

    let result = setup.contract.try_set_evidence(
        &stranger,
        &auditor,
        &hash,
        &EvidenceKind::Attestation,
        &report,
    );
    assert_eq!(
        result.err().unwrap().unwrap(),
        ContractErrors::UnauthorizedSigner.into()
    );
}
