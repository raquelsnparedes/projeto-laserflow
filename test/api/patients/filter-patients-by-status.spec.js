const request = require("supertest");
const { expect } = require("chai");
const { loadFreshApp } = require("../../helpers/loadFreshApp");

async function loginAs(app, credentials) {
  const response = await request(app)
    .post("/api/auth/login")
    .send(credentials);

  expect(response.status).to.equal(200);
  expect(response.body).to.have.property("accessToken").that.is.a("string");

  return response.body;
}

async function createPatientAsDoctor(app, payload) {
  const doctorAuth = await loginAs(app, {
    login: "medico",
    senha: "medico12345"
  });

  const response = await request(app)
    .post("/api/patients")
    .set("Authorization", `Bearer ${doctorAuth.accessToken}`)
    .send(payload);

  expect(response.status).to.equal(201);

  return response.body;
}

async function updateSessionStatusAsSecretary(app, accessToken, sessionId, payload) {
  const response = await request(app)
    .patch(`/api/sessions/${sessionId}/status`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(payload);

  expect(response.status).to.equal(200);

  return response.body;
}

async function createPatientInTreatment(app, payload) {
  const patient = await createPatientAsDoctor(app, payload);
  const secretaryAuth = await loginAs(app, {
    login: "secretaria",
    senha: "secretaria12345"
  });

  const scheduledAt = "2026-05-02T14:00:00Z";

  await updateSessionStatusAsSecretary(app, secretaryAuth.accessToken, patient.sessions[0].id, {
    status: "confirmada",
    scheduledAt
  });

  await updateSessionStatusAsSecretary(app, secretaryAuth.accessToken, patient.sessions[0].id, {
    status: "concluida",
    scheduledAt
  });

  return patient;
}

async function createPatientWithCompletedTreatment(app, payload) {
  const patient = await createPatientAsDoctor(app, payload);
  const secretaryAuth = await loginAs(app, {
    login: "secretaria",
    senha: "secretaria12345"
  });

  for (let index = 0; index < patient.sessions.length; index += 1) {
    const scheduledAt = `2026-05-0${index + 2}T14:00:00Z`;

    await updateSessionStatusAsSecretary(app, secretaryAuth.accessToken, patient.sessions[index].id, {
      status: "confirmada",
      scheduledAt
    });

    await updateSessionStatusAsSecretary(app, secretaryAuth.accessToken, patient.sessions[index].id, {
      status: "concluida",
      scheduledAt
    });
  }

  return patient;
}

async function createDesistantPatient(app, payload) {
  const patient = await createPatientAsDoctor(app, payload);
  const secretaryAuth = await loginAs(app, {
    login: "secretaria",
    senha: "secretaria12345"
  });

  const response = await request(app)
    .post(`/api/patients/${patient.id}/desistance`)
    .set("Authorization", `Bearer ${secretaryAuth.accessToken}`)
    .send({
      motivo: "Paciente optou por interromper o tratamento."
    });

  expect(response.status).to.equal(200);

  return patient;
}

async function listPatientsAsSecretary(app, query = "") {
  const secretaryAuth = await loginAs(app, {
    login: "secretaria",
    senha: "secretaria12345"
  });

  const response = await request(app)
    .get(`/api/patients${query}`)
    .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

  return response;
}

describe("User Story #11 - Filtro de pacientes por status", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("[#57] filtra pacientes com status indicada", async () => {
    const createdPatient = await createPatientAsDoctor(app, {
      nome: "Maria da Silva",
      telefone: "11999999999",
      motivoIndicacao: "Melasma facial"
    });

    await createPatientInTreatment(app, {
      nome: "Ana Souza",
      telefone: "21988888888",
      motivoIndicacao: "Depilacao a laser"
    });

    const response = await listPatientsAsSecretary(app, "?status=indicada&page=1&size=20");

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      page: 1,
      size: 20,
      total: 1
    });
    expect(response.body.items).to.be.an("array").with.lengthOf(1);
    expect(response.body.items[0]).to.deep.include({
      id: createdPatient.id,
      nome: "Maria da Silva",
      telefone: "11999999999",
      motivoIndicacao: "Melasma facial",
      status: "indicada",
      indicadaPor: createdPatient.indicadaPor,
      createdAt: createdPatient.createdAt,
      updatedAt: createdPatient.updatedAt
    });
  });

  it("[#58] filtra pacientes com status em_tratamento", async () => {
    await createPatientAsDoctor(app, {
      nome: "Maria da Silva",
      telefone: "11999999999",
      motivoIndicacao: "Melasma facial"
    });

    const createdPatient = await createPatientInTreatment(app, {
      nome: "Ana Souza",
      telefone: "21988888888",
      motivoIndicacao: "Depilacao a laser"
    });

    const response = await listPatientsAsSecretary(app, "?status=em_tratamento&page=1&size=20");

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      page: 1,
      size: 20,
      total: 1
    });
    expect(response.body.items).to.be.an("array").with.lengthOf(1);
    expect(response.body.items[0]).to.include({
      id: createdPatient.id,
      nome: "Ana Souza",
      telefone: "21988888888",
      motivoIndicacao: "Depilacao a laser",
      status: "em_tratamento",
      indicadaPor: createdPatient.indicadaPor
    });
    expect(response.body.items[0]).to.have.property("createdAt").that.is.a("string");
    expect(response.body.items[0]).to.have.property("updatedAt").that.is.a("string");
  });

  it("[#59] filtra pacientes com status tratamento_concluido", async () => {
    await createPatientAsDoctor(app, {
      nome: "Maria da Silva",
      telefone: "11999999999",
      motivoIndicacao: "Melasma facial"
    });

    const createdPatient = await createPatientWithCompletedTreatment(app, {
      nome: "Carla Mendes",
      telefone: "31977777777",
      motivoIndicacao: "Rejuvenescimento"
    });

    const response = await listPatientsAsSecretary(app, "?status=tratamento_concluido&page=1&size=20");

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      page: 1,
      size: 20,
      total: 1
    });
    expect(response.body.items).to.be.an("array").with.lengthOf(1);
    expect(response.body.items[0]).to.include({
      id: createdPatient.id,
      nome: "Carla Mendes",
      telefone: "31977777777",
      motivoIndicacao: "Rejuvenescimento",
      status: "tratamento_concluido",
      indicadaPor: createdPatient.indicadaPor
    });
    expect(response.body.items[0]).to.have.property("createdAt").that.is.a("string");
    expect(response.body.items[0]).to.have.property("updatedAt").that.is.a("string");
  });

  it("[#60] filtra pacientes com status desistente", async () => {
    await createPatientAsDoctor(app, {
      nome: "Maria da Silva",
      telefone: "11999999999",
      motivoIndicacao: "Melasma facial"
    });

    const createdPatient = await createDesistantPatient(app, {
      nome: "Fernanda Lima",
      telefone: "41966666666",
      motivoIndicacao: "Rosacea"
    });

    const response = await listPatientsAsSecretary(app, "?status=desistente&page=1&size=20");

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      page: 1,
      size: 20,
      total: 1
    });
    expect(response.body.items).to.be.an("array").with.lengthOf(1);
    expect(response.body.items[0]).to.include({
      id: createdPatient.id,
      nome: "Fernanda Lima",
      telefone: "41966666666",
      motivoIndicacao: "Rosacea",
      status: "desistente",
      indicadaPor: createdPatient.indicadaPor
    });
    expect(response.body.items[0]).to.have.property("createdAt").that.is.a("string");
    expect(response.body.items[0]).to.have.property("updatedAt").that.is.a("string");
  });

  it("[#61] limpa o filtro de status e volta a visualizar todas as pacientes", async () => {
    const indicatedPatient = await createPatientAsDoctor(app, {
      nome: "Maria da Silva",
      telefone: "11999999999",
      motivoIndicacao: "Melasma facial"
    });

    const patientInTreatment = await createPatientInTreatment(app, {
      nome: "Ana Souza",
      telefone: "21988888888",
      motivoIndicacao: "Depilacao a laser"
    });

    const response = await listPatientsAsSecretary(app, "?page=1&size=20");

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      page: 1,
      size: 20,
      total: 2
    });
    expect(response.body.items).to.deep.include.members([
      {
        id: indicatedPatient.id,
        nome: "Maria da Silva",
        telefone: "11999999999",
        motivoIndicacao: "Melasma facial",
        status: "indicada",
        indicadaPor: indicatedPatient.indicadaPor,
        createdAt: indicatedPatient.createdAt,
        updatedAt: indicatedPatient.updatedAt
      },
      {
        id: patientInTreatment.id,
        nome: "Ana Souza",
        telefone: "21988888888",
        motivoIndicacao: "Depilacao a laser",
        status: "em_tratamento",
        indicadaPor: patientInTreatment.indicadaPor,
        createdAt: response.body.items.find((patient) => patient.id === patientInTreatment.id).createdAt,
        updatedAt: response.body.items.find((patient) => patient.id === patientInTreatment.id).updatedAt
      }
    ]);
  });

  it("[#62] rejeita filtro com status invalido", async () => {
    const response = await listPatientsAsSecretary(app, "?status=cancelada&page=1&size=20");

    expect(response.status).to.equal(400);
    expect(response.body).to.deep.equal({
      message: "Dados invalidos.",
      code: "VALIDATION_ERROR",
      fieldErrors: [
        {
          field: "status",
          message: "Status invalido."
        }
      ]
    });
  });

  it("[#63] bloqueia listagem filtrada para usuario sem permissao", async () => {
    await createPatientAsDoctor(app, {
      nome: "Maria da Silva",
      telefone: "11999999999",
      motivoIndicacao: "Melasma facial"
    });

    const doctorAuth = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const response = await request(app)
      .get("/api/patients?status=indicada&page=1&size=20")
      .set("Authorization", `Bearer ${doctorAuth.accessToken}`);

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });
});
