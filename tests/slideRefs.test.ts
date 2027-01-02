import { describe, expect, it } from 'vitest'
import { slideRefs } from '../src/core/slideRefs'

describe('slideRefs: deck names of the DM bank', () => {
  it('names a second-year deck without a DMI_ prefix', () => {
    expect(slideRefs(['Data_Visualization_2627.pdf p.45, p.53'])).toEqual(['Deck "Data Visualization", pp. 45, 53'])
  })
  it('leaves "_revised" out of a lecture name', () => {
    expect(slideRefs(['03_Data_Preprocessing_MGIDMI2526_revised.pdf p.40'])).toEqual(['Deck 3 (Data Preprocessing), p. 40'])
  })
  it('keeps the other names as they were', () => {
    expect(slideRefs(['DMI_Density_and_Soft_Clustering_2627.pdf p.3', '06_AssociationRules_and_RFM_MGIDMI2627_Moodle (1).pdf p.13'])).toEqual([
      'Deck 6 (AssociationRules and RFM), p. 13',
      'Deck "Density and Soft Clustering", p. 3',
    ])
  })
})
