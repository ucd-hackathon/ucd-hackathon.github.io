// Based on https://www.stouras.com/simulation/answers.js, with completed education for the hackathon.
const COUNTRIES = [
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda',
  'Argentina', 'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain',
  'Bangladesh', 'Barbados', 'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia',
  'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso',
  'Burundi', 'Cabo Verde', 'Cambodia', 'Cameroon', 'Canada', 'Central African Republic',
  'Chad', 'Chile', 'China', 'Colombia', 'Comoros', 'Congo (DRC)', 'Congo (Republic)',
  'Costa Rica', 'Croatia', 'Cuba', 'Cyprus', 'Czech Republic', 'Denmark', 'Djibouti',
  'Dominica', 'Dominican Republic', 'Ecuador', 'Egypt', 'El Salvador', 'Equatorial Guinea',
  'Eritrea', 'Estonia', 'Eswatini', 'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon',
  'Gambia', 'Georgia', 'Germany', 'Ghana', 'Greece', 'Grenada', 'Guatemala', 'Guinea',
  'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras', 'Hungary', 'Iceland', 'India', 'Indonesia',
  'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Ivory Coast', 'Jamaica', 'Japan', 'Jordan',
  'Kazakhstan', 'Kenya', 'Kiribati', 'Kosovo', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia',
  'Lebanon', 'Lesotho', 'Liberia', 'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg',
  'Madagascar', 'Malawi', 'Malaysia', 'Maldives', 'Mali', 'Malta', 'Marshall Islands',
  'Mauritania', 'Mauritius', 'Mexico', 'Micronesia', 'Moldova', 'Monaco', 'Mongolia',
  'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia', 'Nauru', 'Nepal',
  'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Korea',
  'North Macedonia', 'Norway', 'Oman', 'Pakistan', 'Palau', 'Palestine', 'Panama',
  'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland', 'Portugal', 'Qatar',
  'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', 'Saint Lucia',
  'Saint Vincent and the Grenadines', 'Samoa', 'San Marino', 'Sao Tome and Principe',
  'Saudi Arabia', 'Senegal', 'Serbia', 'Seychelles', 'Sierra Leone', 'Singapore', 'Slovakia',
  'Slovenia', 'Solomon Islands', 'Somalia', 'South Africa', 'South Korea', 'South Sudan',
  'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Sweden', 'Switzerland', 'Syria', 'Taiwan',
  'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tonga',
  'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Tuvalu', 'Uganda', 'Ukraine',
  'United Arab Emirates', 'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan',
  'Vanuatu', 'Vatican City', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe'];

/* One entry per select on the registration form, keyed by its PROFILE field
   (so a caller can walk a stored profile without a lookup table). */
const builds = ['Never', 'Once', '2–5 times', '6–10 times', 'More than 10 times'];
export const choices = {
  age: ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'],
  gender: ['Male', 'Female', 'Non-binary', 'Prefer not to say', 'Other'],
  nationality: COUNTRIES,
  country: COUNTRIES,
  highestCompletedEducation: ['Below secondary level', 'Secondary school',
    'Certificate or diploma', 'Bachelor’s degree', 'Postgraduate certificate or diploma',
    'Master’s degree (including MBA)', 'Doctorate (including PhD)', 'Other'],
  occupation: ['Student', 'Employed full-time', 'Employed part-time',
    'Self-employed', 'Unemployed', 'Retired', 'Other'],
  industry: ['Agriculture & Food', 'Banking & Financial Services',
    'Construction & Real Estate', 'Consulting', 'Consumer Goods & Retail',
    'Education & Research', 'Energy & Utilities', 'Engineering & Manufacturing',
    'Entertainment & Media', 'Government & Public Sector', 'Healthcare & Pharmaceuticals',
    'Hospitality & Tourism', 'Insurance', 'Legal Services', 'Logistics & Transportation',
    'Marketing & Advertising', 'Non-profit & NGO', 'Technology & Software',
    'Telecommunications', 'Other'],
  englishFluency: ['Native speaker', 'Fluent', 'Advanced', 'Intermediate', 'Basic'],
  ucdAffiliation: ['Student', 'Faculty', 'Professional staff', 'Researcher', 'Other'],
  academicDiscipline: ['Business', 'Engineering', 'Computer Science', 'Science', 'Humanities',
    'Social Sciences', 'Health Sciences', 'Other'],
  programmingExperience: ['None', 'Beginner', 'Intermediate', 'Advanced', 'Expert'],
  generativeAiUse: ['Never', 'Less than monthly', 'Monthly', 'Weekly', 'Daily', 'Multiple times daily'],
  agentBuildingExperience: builds,
  ragBuildingExperience: builds
};

export const agentUses = [
  'Shopping online', 'Selling products to others', 'Researching a topic',
  'Studying or practising skills', 'Writing or editing content', 'Coding or debugging',
  'Analysing data', 'Managing email or calendars', 'Planning or booking travel',
  'Automating work tasks', 'Other'
];
export const exclusiveUses = ['I haven’t used AI agents', 'I’m not sure whether I’ve used one'];

// UCD Smurfit programme finder and Executive Development MSc pathways, December 2026.
const researchAreas = ['Accounting', 'Banking and Finance', 'Industrial Relations and Human Resources',
  'Management', 'Management Information Systems', 'Marketing', 'Other research area'];
export const programmes = {
  MSc: [
    'MSc in Accounting and Financial Management',
    'MSc in Aviation Finance',
    'MSc in Biotherapeutics and Business',
    'MSc in Biotechnology and Business',
    'MSc in Business & Executive Coaching',
    'MSc in Business (Leadership & Management Practice)',
    'MSc in Business Analytics & Artificial Intelligence',
    'MSc in Digital Innovation & AI',
    'MSc in Digital Marketing',
    'MSc in Finance',
    'MSc in Financial Data Science',
    'MSc in Food Business Strategy',
    'MSc in Human Resource Management',
    'MSc in International Business',
    'MSc in International Law and Business',
    'MSc in International Management / CEMS MIM',
    'MSc in Management',
    'MSc in Management Consultancy',
    'MSc in Management Online',
    'MSc in Marketing',
    'MSc in Marketing and Retail Innovation',
    'MSc in Marketing Practice',
    'MSc in Project Management',
    'MSc in Project Management Online (Part-Time)',
    'MSc in Quantitative Finance',
    'MSc in Strategic Management',
    'MSc in Sustainable Finance',
    'MSc in Sustainable Supply Chain Management',
    'Other MSc'
  ],
  MBA: ['UCD Smurfit Full-Time MBA', 'Other MBA'],
  'Executive MBA (EMBA)': ['UCD Smurfit Executive MBA', 'Other Executive MBA'],
  MAcc: ['UCD Smurfit Master of Accounting', 'Other Master of Accounting'],
  'Other master’s': ['MA', 'ME', 'LLM', 'Other master’s degree'],
  PhD: researchAreas,
  MPhil: researchAreas,
  Undergraduate: ['BSc Business', 'Business & Law', 'Commerce', 'Commerce International',
    'Economics & Finance', 'Other undergraduate programme'],
  'Certificate or diploma': ['Graduate Certificate', 'Graduate Diploma', 'Professional Certificate',
    'Professional Diploma', 'Other certificate or diploma'],
  'Exchange or visiting': ['Undergraduate exchange', 'Postgraduate exchange', 'Visiting student', 'Other exchange'],
  Other: ['Other taught programme', 'Other research programme', 'Other programme']
};
