'use strict';
const BusinessValidator = require('./business.validator');
const ApiError = require('../../../utils/ApiError');

describe('BusinessValidator.validateCreate', () => {
  const valid = {
    name: 'Acme Corp',
    legal_name: 'Acme Corporation Ltd',
    default_currency: 'USD',
    financial_year_start: '2024-01-01',
    country: 'US',
    address_line_1: '100 Main St',
    city: 'New York',
  };

  it('passes for a valid payload', () => {
    expect(() => BusinessValidator.validateCreate(valid)).not.toThrow();
  });

  it('throws when name is missing', () => {
    const { name, ...rest } = valid;
    expect(() => BusinessValidator.validateCreate(rest)).toThrow();
  });

  it('throws when currency is invalid', () => {
    expect(() => BusinessValidator.validateCreate({ ...valid, default_currency: 'us' })).toThrow();
  });

  it('throws when financial_year_start format is wrong', () => {
    expect(() =>
      BusinessValidator.validateCreate({ ...valid, financial_year_start: '01/01/2024' }),
    ).toThrow();
  });

  it('throws when email is malformed', () => {
    expect(() => BusinessValidator.validateCreate({ ...valid, email: 'not-an-email' })).toThrow();
  });
});

describe('BusinessValidator.validateUpdate', () => {
  it('passes for valid partial payload', () => {
    expect(() => BusinessValidator.validateUpdate({ name: 'New Name' })).not.toThrow();
  });

  it('throws when body is empty', () => {
    expect(() => BusinessValidator.validateUpdate({})).toThrow();
  });
});

describe('BusinessValidator.validateUuid', () => {
  it('passes for valid UUID', () => {
    expect(() =>
      BusinessValidator.validateUuid('88c54e2e-b710-4071-ad6d-818d15908bb5'),
    ).not.toThrow();
  });

  it('throws for invalid UUID', () => {
    expect(() => BusinessValidator.validateUuid('not-a-uuid')).toThrow();
  });
});
