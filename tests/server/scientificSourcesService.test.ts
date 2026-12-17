import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  mergeDeduplicatedCitations,
  normalizeVerifiedDoi,
  parseCrossrefResponse,
  parseEuropePmcResponse,
  sanitizeExternalHttpUrl,
  searchScientificSourcesSafely,
} from '../../server/scientificSourcesService';

describe('scientificSourcesService multi-source open science search', () => {
  const originalFetch = globalThis.fetch;
  const originalDisableFlag = process.env.ALBA_DISABLE_EXTERNAL_LOOKUP;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalDisableFlag === undefined) {
      delete process.env.ALBA_DISABLE_EXTERNAL_LOOKUP;
    } else {
      process.env.ALBA_DISABLE_EXTERNAL_LOOKUP = originalDisableFlag;
    }
    vi.restoreAllMocks();
  });

  it('validates DOIs strictly and rejects private/non-HTTPS URLs (anti-SSRF)', () => {
    expect(normalizeVerifiedDoi('https://doi.org/10.1519/JSC.0000000000001764')).toBe(
      '10.1519/JSC.0000000000001764'
    );
    expect(normalizeVerifiedDoi('doi:10.1007/s40279-020-01300-0')).toBe('10.1007/s40279-020-01300-0');
    expect(normalizeVerifiedDoi('not-a-doi')).toBeUndefined();
    expect(normalizeVerifiedDoi('10.1000/bad whitespace')).toBeUndefined();

    expect(sanitizeExternalHttpUrl('https://pubmed.ncbi.nlm.nih.gov/28641044/')).toBe(
      'https://pubmed.ncbi.nlm.nih.gov/28641044/'
    );
    expect(sanitizeExternalHttpUrl('http://pubmed.ncbi.nlm.nih.gov/28641044/')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://127.0.0.1/secret')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://169.254.169.254/latest/meta-data/')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://metadata.google.internal/')).toBeNull();
  });

  it('parses Europe PMC and Crossref payloads cleanly and deduplicates overlapping DOIs/titles', () => {
    const epmc = parseEuropePmcResponse({
      resultList: {
        result: [
          {
            pmid: '28641044',
            pmcid: 'PMC5500001',
            doi: '10.1519/JSC.0000000000001764',
            title: '<b>Dose-response</b> relationship between resistance training volume and hypertrophy',
            journalTitle: 'J Strength Cond Res',
            pubYear: '2017',
          },
        ],
      },
    });
    expect(epmc).toHaveLength(1);
    expect(epmc[0]).toMatchObject({
      kind: 'europe_pmc',
      doi: '10.1519/JSC.0000000000001764',
      year: '2017',
      url: 'https://europepmc.org/article/PMC/5500001',
    });

    const crossref = parseCrossrefResponse({
      message: {
        items: [
          {
            DOI: '10.1519/JSC.0000000000001764',
            title: ['Duplicate study by DOI'],
            'container-title': ['J Strength Cond Res'],
            published: { 'date-parts': [[2017]] },
          },
          {
            DOI: '10.1136/bjsports-2017-097608',
            title: ['Dietary protein supplementation and resistance training gains'],
            'container-title': ['Br J Sports Med'],
            published: { 'date-parts': [[2018]] },
          },
        ],
      },
    });
    expect(crossref).toHaveLength(2);

    const merged = mergeDeduplicatedCitations([epmc, crossref], 5);
    expect(merged).toHaveLength(2);
    expect(merged.map((m) => m.doi)).toEqual([
      '10.1519/JSC.0000000000001764',
      '10.1136/bjsports-2017-097608',
    ]);
  });

  it('merges PubMed, Europe PMC, and Crossref in parallel while tolerating partial API failure', async () => {
    delete process.env.ALBA_DISABLE_EXTERNAL_LOOKUP;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi')) {
        return new Response(JSON.stringify({ esearchresult: { idlist: ['28641044'] } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi')) {
        return new Response(
          JSON.stringify({
            result: {
              '28641044': {
                uid: '28641044',
                title: 'Resistance training volume systematic review',
                source: 'Sports Med',
                pubdate: '2022 Mar',
                articleids: [{ idtype: 'doi', value: '10.1007/s40279-022-01600-1' }],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('ebi.ac.uk/europepmc')) {
        return new Response('Upstream error', { status: 503 });
      }
      if (url.includes('api.crossref.org/works')) {
        return new Response(
          JSON.stringify({
            message: {
              items: [
                {
                  DOI: '10.1007/s40279-022-01600-1',
                  title: ['Resistance training volume systematic review'],
                  'container-title': ['Sports Med'],
                  published: { 'date-parts': [[2022]] },
                },
                {
                  DOI: '10.1080/02640414.2023.1234567',
                  title: ['Barefoot running biomechanics and intrinsic foot strength'],
                  'container-title': ['J Sports Sci'],
                  published: { 'date-parts': [[2023]] },
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    const citations = await searchScientificSourcesSafely(
      'beneficios de entrenar descalzo y fuerza del pie',
      'anatomy_biomechanics',
      5
    );

    expect(citations.length).toBeGreaterThanOrEqual(3);
    expect(citations.some((c) => c.kind === 'pubmed' && c.doi === '10.1007/s40279-022-01600-1')).toBe(true);
    expect(citations.some((c) => c.kind === 'crossref' && c.doi === '10.1080/02640414.2023.1234567')).toBe(
      true
    );
    // Duplicate DOI from Crossref was deduplicated against PubMed
    expect(citations.filter((c) => c.doi === '10.1007/s40279-022-01600-1')).toHaveLength(1);
    for (const c of citations) {
      expect(c.url.startsWith('https://')).toBe(true);
    }
  });
});
