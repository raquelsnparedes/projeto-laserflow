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

async function createPatientAsDoctor(app, overrides = {}) {
  const doctorAuth = await loginAs(app, {
    login: "medico",
    senha: "medico12345"
  });

  const payload = {
    nome: "Maria da Silva",
    telefone: "11999998888",
    motivoIndicacao: "Melasma facial",
    ...overrides
  };

  const response = await request(app)
    .post("/api/patients")
    .set("Authorization", `Bearer ${doctorAuth.accessToken}`)
    .send(payload);

  expect(response.status).to.equal(201);

  return {
    auth: doctorAuth,
    patient: response.body
  };
}

async function updateSessionStatusAsSecretary(app, sessionId, payload) {
  const secretaryAuth = await loginAs(app, {
    login: "secretaria",
    senha: "secretaria12345"
  });

  const response = await request(app)
    .patch(`/api/sessions/${sessionId}/status`)
    .set("Authorization", `Bearer ${secretaryAuth.accessToken}`)
    .send(payload);

  expect(response.status).to.equal(200);

  return response.body;
}

describe("User Story #12 - Visualizacao do historico da paciente", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("[#64] consulta detalhes da paciente com as tres sessoes vinculadas", async () => {
    const { patient } = await createPatientAsDoctor(app);
    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get(`/api/patients/${patient.id}`)
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.id,
      nome: "Maria da Silva",
      telefone: "11999998888",
      motivoIndicacao: "Melasma facial",
      status: "indicada",
      indicadaPor: patient.indicadaPor,
      createdAt: patient.createdAt,
      updatedAt: patient.updatedAt
    });
    expect(response.body.sessions).to.be.an("array").with.lengthOf(3);

    response.body.sessions.forEach((session, index) => {
      expect(session).to.include({
        patientId: patient.id,
        ordem: index + 1,
        status: "pendente_agendamento",
        scheduledAt: null
      });
      expect(session).to.have.property("id").that.is.a("string");
      expect(session).to.have.property("createdAt").that.is.a("string");
      expect(session).to.have.property("updatedAt").that.is.a("string");
    });
  });

  it("[#65] exibe status e data das sessoes quando houver agendamento", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Ana Souza",
      telefone: "21988887777",
      motivoIndicacao: "Rejuvenescimento"
    });
    const concludedAt = "2026-05-02T14:00:00Z";
    const confirmedAt = "2026-05-10T09:30:00Z";

    await updateSessionStatusAsSecretary(app, patient.sessions[0].id, {
      status: "confirmada",
      scheduledAt: concludedAt
    });
    await updateSessionStatusAsSecretary(app, patient.sessions[0].id, {
      status: "concluida",
      scheduledAt: concludedAt
    });
    await updateSessionStatusAsSecretary(app, patient.sessions[1].id, {
      status: "confirmada",
      scheduledAt: confirmedAt
    });

    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get(`/api/patients/${patient.id}`)
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.id,
      nome: "Ana Souza",
      telefone: "21988887777",
      motivoIndicacao: "Rejuvenescimento",
      status: "em_tratamento",
      indicadaPor: patient.indicadaPor
    });
    expect(response.body.sessions).to.deep.equal([
      {
        id: response.body.sessions[0].id,
        patientId: patient.id,
        ordem: 1,
        status: "concluida",
        scheduledAt: concludedAt,
        createdAt: response.body.sessions[0].createdAt,
        updatedAt: response.body.sessions[0].updatedAt
      },
      {
        id: response.body.sessions[1].id,
        patientId: patient.id,
        ordem: 2,
        status: "confirmada",
        scheduledAt: confirmedAt,
        createdAt: response.body.sessions[1].createdAt,
        updatedAt: response.body.sessions[1].updatedAt
      },
      {
        id: response.body.sessions[2].id,
        patientId: patient.id,
        ordem: 3,
        status: "pendente_agendamento",
        scheduledAt: null,
        createdAt: response.body.sessions[2].createdAt,
        updatedAt: response.body.sessions[2].updatedAt
      }
    ]);
  });

  it("[#66] consulta historico de paciente em tratamento para acompanhar o progresso", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Juliana Costa",
      telefone: "31977776666",
      motivoIndicacao: "Cicatriz acneica"
    });
    const concludedAt = "2026-05-03T13:00:00Z";
    const scheduledAt = "2026-05-17T13:00:00Z";

    await updateSessionStatusAsSecretary(app, patient.sessions[0].id, {
      status: "confirmada",
      scheduledAt: concludedAt
    });
    await updateSessionStatusAsSecretary(app, patient.sessions[0].id, {
      status: "concluida",
      scheduledAt: concludedAt
    });
    await updateSessionStatusAsSecretary(app, patient.sessions[1].id, {
      status: "pre_agendada",
      scheduledAt
    });

    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get(`/api/patients/${patient.id}`)
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.id,
      nome: "Juliana Costa",
      telefone: "31977776666",
      motivoIndicacao: "Cicatriz acneica",
      status: "em_tratamento",
      indicadaPor: patient.indicadaPor
    });
    expect(response.body.sessions).to.deep.equal([
      {
        id: response.body.sessions[0].id,
        patientId: patient.id,
        ordem: 1,
        status: "concluida",
        scheduledAt: concludedAt,
        createdAt: response.body.sessions[0].createdAt,
        updatedAt: response.body.sessions[0].updatedAt
      },
      {
        id: response.body.sessions[1].id,
        patientId: patient.id,
        ordem: 2,
        status: "pre_agendada",
        scheduledAt,
        createdAt: response.body.sessions[1].createdAt,
        updatedAt: response.body.sessions[1].updatedAt
      },
      {
        id: response.body.sessions[2].id,
        patientId: patient.id,
        ordem: 3,
        status: "pendente_agendamento",
        scheduledAt: null,
        createdAt: response.body.sessions[2].createdAt,
        updatedAt: response.body.sessions[2].updatedAt
      }
    ]);
  });

  it("[#67] consulta historico de paciente com tratamento concluido", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Fernanda Lima",
      telefone: "41966665555",
      motivoIndicacao: "Manchas solares"
    });
    const sessionDates = [
      "2026-05-01T10:00:00Z",
      "2026-05-15T10:00:00Z",
      "2026-05-29T10:00:00Z"
    ];

    for (let index = 0; index < patient.sessions.length; index += 1) {
      await updateSessionStatusAsSecretary(app, patient.sessions[index].id, {
        status: "confirmada",
        scheduledAt: sessionDates[index]
      });
      await updateSessionStatusAsSecretary(app, patient.sessions[index].id, {
        status: "concluida",
        scheduledAt: sessionDates[index]
      });
    }

    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get(`/api/patients/${patient.id}`)
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.id,
      nome: "Fernanda Lima",
      telefone: "41966665555",
      motivoIndicacao: "Manchas solares",
      status: "tratamento_concluido",
      indicadaPor: patient.indicadaPor
    });
    expect(response.body.sessions).to.deep.equal(
      sessionDates.map((scheduledAt, index) => ({
        id: response.body.sessions[index].id,
        patientId: patient.id,
        ordem: index + 1,
        status: "concluida",
        scheduledAt,
        createdAt: response.body.sessions[index].createdAt,
        updatedAt: response.body.sessions[index].updatedAt
      }))
    );
  });

  it("[#68] retorna erro ao consultar paciente inexistente no historico", async () => {
    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get("/api/patients/00000000-0000-0000-0000-000000000000")
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(404);
    expect(response.body).to.deep.equal({
      message: "Paciente nao encontrada.",
      code: "NOT_FOUND"
    });
  });
});
