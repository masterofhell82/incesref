import Config from "./Config";

/* Auth, Access and Users to admin app. */
export const getLogin = `${Config.API_URL}/login`;

export const setLogout = `${Config.API_URL}/logout`;

export const verifytoken = `${Config.API_URL}/verifytoken`;

export const users = `${Config.API_URL}/users`;

export const userChangePassword = `${users}/cambiar-contraseña/`;

// Dashboard
export const statistics = `${Config.API_URL}/statistics`;
export const monthlyCertificates = `${statistics}/monthly`;
export const lastPreimpress = `${statistics}/last-preimpress`;

// Geografia
export const estados = `${Config.API_URL}/estados`;
export const municipios = `${Config.API_URL}/municipios`;
export const parroquias = `${Config.API_URL}/parroquias`;
export const ciudades = `${Config.API_URL}/ciudades`;

// organizaciones
export const cfs = `${Config.API_URL}/cfs`;

//Ambitos (Scopes)
export const scopes = `${Config.API_URL}/ambitos`;

// Entidades de Trabajo
export const employerEntities = `${Config.API_URL}/empleadores`;

// Formaciones
export const programas = `${Config.API_URL}/programas`;
export const tiposFormaciones = `${Config.API_URL}/tipoformacion`;
export const formaciones = `${Config.API_URL}/cursos`;
export const contenidosFormaciones = `${formaciones}/contenido`;

// Routers to Person
export const getPerson = `${Config.API_URL}/person`;
export const getPersonById = (id: string) => `${Config.API_URL}/person/${id}`;

// Roles
export const roles = `${Config.API_URL}/roles`;

// Documentation
export const documentation = `${Config.API_URL}/documentation`;
export const documentationSections = `${documentation}/sections`;
export const documentationSection = (id: number) => `${documentationSections}/${id}`;
export const documentationArticles = `${documentation}/articles`;
export const documentationArticle = (id: number) => `${documentationArticles}/${id}`;
export const documentationImages = `${documentation}/images`;

// Preimpresos
export const preimpresos = `${Config.API_URL}/preimpreso`;


// Cursos Activos
export const activeCourses = `${Config.API_URL}/curso_activo`;

//Certificates
export const certificates = `${Config.API_URL}/certificates`;
export const coursesCertificates = `${certificates}/courses`;
export const certificateTemplates = `${certificates}/templates`;
export const createCertificatesMasives = (preimpreso: string) => `${certificates}/masive/${preimpreso}`;
export const certificatesByPreimpress = (preimpressId: number) => `${Config.API_URL}/certificates/${preimpressId}`;
export const viewCertificate = (id: string) => `${Config.API_URL}/viewcertificate/${id}`;
export const verifyCertificate = (certificate: string) => `${Config.API_URL}/certificate/verify/${certificate}`;
export const getCertificateById = (id: string) => `${Config.API_URL}/certificate/${id}`;
