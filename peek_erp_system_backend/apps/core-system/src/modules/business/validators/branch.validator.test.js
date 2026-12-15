'use strict';
const BranchValidator = require('./branch.validator');

describe('BranchValidator.validateCreate', () => {
  const valid = {
    business_uuid: '88c54e2e-b710-4071-ad6d-818d15908bb5',
    name: 'Main Branch',
    address_line_1: '100 First St',
    city: 'Colombo',
    country: 'LK',
  };

  it('passes for a valid payload', () => {
    expect(() => BranchValidator.validateCreate(valid)).not.toThrow();
  });

  it('throws when business_uuid is missing', () => {
    const { business_uuid, ...rest } = valid;
    expect(() => BranchValidator.validateCreate(rest)).toThrow();
  });

  it('throws when business_uuid is not a UUID', () => {
    expect(() => BranchValidator.validateCreate({ ...valid, business_uuid: 'bad' })).toThrow();
  });

  it('throws for invalid branch_type', () => {
    expect(() =>
      BranchValidator.validateCreate({ ...valid, branch_type: 'invalid_type' }),
    ).toThrow();
  });

  it('passes for valid branch_type', () => {
    expect(() =>
      BranchValidator.validateCreate({ ...valid, branch_type: 'warehouse' }),
    ).not.toThrow();
  });

  it('throws for invalid status', () => {
    expect(() => BranchValidator.validateCreate({ ...valid, status: 'closed' })).toThrow();
  });
});

describe('BranchValidator.validateUpdate', () => {
  it('passes for a valid partial update', () => {
    expect(() => BranchValidator.validateUpdate({ status: 'inactive' })).not.toThrow();
  });

  it('throws when body is empty', () => {
    expect(() => BranchValidator.validateUpdate({})).toThrow();
  });
});
