/**
 * Countries we deliver to (checkout and account address forms): [ISO code, English name, Spanish name].
 * No African countries, by the owner's choice. Comprehensively sanctioned countries (Cuba, Iran, North Korea,
 * Syria, Russia, Belarus, Venezuela) are left out too. Names are written out (not Intl.DisplayNames) so the
 * server and browser always agree and the English name saved on orders never changes.
 */
type Country = readonly [code: string, en: string, es: string];

export const COUNTRY_REGIONS: { region: string; countries: Country[] }[] = [
  {
    region: "North America & Caribbean",
    countries: [
      ["US", "United States", "Estados Unidos"], ["CA", "Canada", "Canadá"], ["MX", "Mexico", "México"],
      ["AG", "Antigua and Barbuda", "Antigua y Barbuda"], ["AW", "Aruba", "Aruba"], ["BS", "Bahamas", "Bahamas"],
      ["BB", "Barbados", "Barbados"], ["BZ", "Belize", "Belice"], ["BM", "Bermuda", "Bermudas"],
      ["KY", "Cayman Islands", "Islas Caimán"], ["CR", "Costa Rica", "Costa Rica"], ["CW", "Curaçao", "Curazao"],
      ["DM", "Dominica", "Dominica"], ["DO", "Dominican Republic", "República Dominicana"], ["SV", "El Salvador", "El Salvador"],
      ["GD", "Grenada", "Granada"], ["GT", "Guatemala", "Guatemala"], ["HT", "Haiti", "Haití"], ["HN", "Honduras", "Honduras"],
      ["JM", "Jamaica", "Jamaica"], ["NI", "Nicaragua", "Nicaragua"], ["PA", "Panama", "Panamá"],
      ["PR", "Puerto Rico", "Puerto Rico"], ["KN", "Saint Kitts and Nevis", "San Cristóbal y Nieves"],
      ["LC", "Saint Lucia", "Santa Lucía"], ["VC", "Saint Vincent and the Grenadines", "San Vicente y las Granadinas"],
      ["TT", "Trinidad and Tobago", "Trinidad y Tobago"],
    ],
  },
  {
    region: "South America",
    countries: [
      ["AR", "Argentina", "Argentina"], ["BO", "Bolivia", "Bolivia"], ["BR", "Brazil", "Brasil"], ["CL", "Chile", "Chile"],
      ["CO", "Colombia", "Colombia"], ["EC", "Ecuador", "Ecuador"], ["GY", "Guyana", "Guyana"], ["PY", "Paraguay", "Paraguay"],
      ["PE", "Peru", "Perú"], ["SR", "Suriname", "Surinam"], ["UY", "Uruguay", "Uruguay"],
    ],
  },
  {
    region: "Europe",
    countries: [
      ["AL", "Albania", "Albania"], ["AT", "Austria", "Austria"], ["BE", "Belgium", "Bélgica"],
      ["BA", "Bosnia and Herzegovina", "Bosnia y Herzegovina"], ["BG", "Bulgaria", "Bulgaria"], ["HR", "Croatia", "Croacia"],
      ["CY", "Cyprus", "Chipre"], ["CZ", "Czech Republic", "República Checa"], ["DK", "Denmark", "Dinamarca"],
      ["EE", "Estonia", "Estonia"], ["FI", "Finland", "Finlandia"], ["FR", "France", "Francia"], ["DE", "Germany", "Alemania"],
      ["GR", "Greece", "Grecia"], ["HU", "Hungary", "Hungría"], ["IS", "Iceland", "Islandia"], ["IE", "Ireland", "Irlanda"],
      ["IT", "Italy", "Italia"], ["LV", "Latvia", "Letonia"], ["LT", "Lithuania", "Lituania"], ["LU", "Luxembourg", "Luxemburgo"],
      ["MT", "Malta", "Malta"], ["MD", "Moldova", "Moldavia"], ["MC", "Monaco", "Mónaco"], ["ME", "Montenegro", "Montenegro"],
      ["NL", "Netherlands", "Países Bajos"], ["MK", "North Macedonia", "Macedonia del Norte"], ["NO", "Norway", "Noruega"],
      ["PL", "Poland", "Polonia"], ["PT", "Portugal", "Portugal"], ["RO", "Romania", "Rumania"], ["RS", "Serbia", "Serbia"],
      ["SK", "Slovakia", "Eslovaquia"], ["SI", "Slovenia", "Eslovenia"], ["ES", "Spain", "España"], ["SE", "Sweden", "Suecia"],
      ["CH", "Switzerland", "Suiza"], ["UA", "Ukraine", "Ucrania"], ["GB", "United Kingdom", "Reino Unido"],
    ],
  },
  {
    region: "Middle East",
    countries: [
      ["BH", "Bahrain", "Baréin"], ["IQ", "Iraq", "Irak"], ["IL", "Israel", "Israel"], ["JO", "Jordan", "Jordania"],
      ["KW", "Kuwait", "Kuwait"], ["LB", "Lebanon", "Líbano"], ["OM", "Oman", "Omán"], ["QA", "Qatar", "Catar"],
      ["SA", "Saudi Arabia", "Arabia Saudita"], ["TR", "Turkey", "Turquía"], ["AE", "United Arab Emirates", "Emiratos Árabes Unidos"],
    ],
  },
  {
    region: "Asia",
    countries: [
      ["AM", "Armenia", "Armenia"], ["AZ", "Azerbaijan", "Azerbaiyán"], ["BD", "Bangladesh", "Bangladés"],
      ["KH", "Cambodia", "Camboya"], ["CN", "China", "China"], ["GE", "Georgia", "Georgia"], ["HK", "Hong Kong", "Hong Kong"],
      ["IN", "India", "India"], ["ID", "Indonesia", "Indonesia"], ["JP", "Japan", "Japón"], ["KZ", "Kazakhstan", "Kazajistán"],
      ["MO", "Macao", "Macao"], ["MY", "Malaysia", "Malasia"], ["MV", "Maldives", "Maldivas"], ["MN", "Mongolia", "Mongolia"],
      ["NP", "Nepal", "Nepal"], ["PK", "Pakistan", "Pakistán"], ["PH", "Philippines", "Filipinas"], ["SG", "Singapore", "Singapur"],
      ["KR", "South Korea", "Corea del Sur"], ["LK", "Sri Lanka", "Sri Lanka"], ["TW", "Taiwan", "Taiwán"],
      ["TH", "Thailand", "Tailandia"], ["UZ", "Uzbekistan", "Uzbekistán"], ["VN", "Vietnam", "Vietnam"],
    ],
  },
  {
    region: "Oceania",
    countries: [["AU", "Australia", "Australia"], ["FJ", "Fiji", "Fiyi"], ["NZ", "New Zealand", "Nueva Zelanda"], ["PG", "Papua New Guinea", "Papúa Nueva Guinea"]],
  },
];

export const DEFAULT_COUNTRY = "United States";

/** Every listed country, flat. */
export const COUNTRIES = COUNTRY_REGIONS.flatMap((r) => r.countries.map(([code, en, es]) => ({ code, en, es })));
