const spain =
  "https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/dam/jcr%3A5642121e-31b6-448d-95f3-fdc8671f5128/Balance%20de%20Criminalidad%20Cuarto%20Trimestre%202024.pdf";
const municipality = {
  scope: "Municipal offences including cybercrime · provisional",
  source: "Spain Ministry of the Interior",
};
export const cityReports: Record<
  string,
  {
    scope: string;
    source: string;
    url: string;
    previous: number;
    total: number;
  }
> = {
  barcelona: {
    ...municipality,
    previous: 186166,
    total: 175867,
    url: spain + "#page=231",
  },
  seville: {
    ...municipality,
    previous: 53760,
    total: 51147,
    url: spain + "#page=97",
  },
  frankfurt: {
    scope: "Registered cases · Frankfurt police jurisdiction",
    source: "Hesse Police",
    previous: 114969,
    total: 113267,
    url: "https://www.polizei.hessen.de/sites/polizei.hessen.de/files/2025-10/praesentation_pks_2024_pressekonferenz_fin.pdf#page=2",
  },
  heidelberg: {
    scope: "Recorded offences · citywide",
    source: "Heidelberg statistical yearbook",
    previous: 14015,
    total: 12897,
    url: "https://www.heidelberg.de/site/Heidelberg2021/get/documents_E-528362721/heidelberg/Objektdatenbank/12/PDF/Statistik/Statistisches%20Jahrbuch/12_pdf_Statistisches%20Jahrbuch-Sicherheit.pdf#page=1",
  },
  osaka: {
    scope: "Penal Code offences · citywide",
    source: "City of Osaka",
    previous: 40011 - 603,
    total: 40011,
    url: "https://www.city.osaka.lg.jp/shimin/cmsfiles/contents/0000036/36925/r6syuyou.pdf#page=1",
  },
};
