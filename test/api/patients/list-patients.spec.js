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
    motivoIndicacao: "Tratamento de melasma",
    ...overrides
  };

  const response = await request(app)
    .post("/api/patients")
    .set("Authorization", `Bearer ${doctorAuth.accessToken}`)
    .send(payload);

  expect(response.status).to.equal(201);

  return response.body;
}

describe("User Story #10 - Listagem de pacientes", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("[#53] lista pacientes para a secretaria com os campos minimos exibidos", async () => {
    await createPatientAsDoctor(app, {
      nome: "Maria da Silva",
      telefone: "11999998888",
      motivoIndicacao: "Tratamento de melasma"
    });

    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get("/api/patients")
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      page: 1,
      size: 20,
      total: 1
    });
    expect(response.body.items).to.be.an("array").with.lengthOf(1);
    expect(response.body.items[0]).to.include({
      nome: "Maria da Silva",
      telefone: "11999998888",
      status: "indicada"
    });
    expect(response.body.items[0]).to.have.property("id").that.is.a("string");
    expect(response.body.items[0]).to.have.property("motivoIndicacao").that.is.a("string");
    expect(response.body.items[0]).to.have.property("indicadaPor").that.is.a("string");
    expect(response.body.items[0]).to.have.property("createdAt").that.is.a("string");
    expect(response.body.items[0]).to.have.property("updatedAt").that.is.a("string");
    expect(response.body.items[0]).to.not.have.property("sessions");
  });

  it("[#54] exibe na listagem a paciente indicada previamente pelo medico", async () => {
    const createdPatient = await createPatientAsDoctor(app, {
      nome: "Ana Costa",
      telefone: "21988887777",
      motivoIndicacao: "Tratamento de cicatriz"
    });

    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get("/api/patients")
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body.items).to.deep.include({
      id: createdPatient.id,
      nome: "Ana Costa",
      telefone: "21988887777",
      motivoIndicacao: "Tratamento de cicatriz",
      status: "indicada",
      indicadaPor: createdPatient.indicadaPor,
      createdAt: createdPatient.createdAt,
      updatedAt: createdPatient.updatedAt
    });
  });

  it("[#55] consulta os detalhes da paciente a partir do identificador obtido na listagem", async () => {
    const createdPatient = await createPatientAsDoctor(app, {
      nome: "Juliana Pereira",
      telefone: "11911112222",
      motivoIndicacao: "Tratamento de acne"
    });

    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const listResponse = await request(app)
      .get("/api/patients")
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(listResponse.status).to.equal(200);
    const listedPatient = listResponse.body.items.find((patient) => patient.id === createdPatient.id);

    expect(listedPatient).to.exist;

    const detailsResponse = await request(app)
      .get(`/api/patients/${listedPatient.id}`)
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(detailsResponse.status).to.equal(200);
    expect(detailsResponse.body).to.include({
      id: createdPatient.id,
      nome: "Juliana Pereira",
      telefone: "11911112222",
      motivoIndicacao: "Tratamento de acne",
      status: "indicada",
      indicadaPor: createdPatient.indicadaPor,
      createdAt: createdPatient.createdAt,
      updatedAt: createdPatient.updatedAt
    });
    expect(detailsResponse.body.sessions).to.be.an("array").with.lengthOf(3);
  });

  it("[#56] impede acesso a listagem de pacientes por perfil sem permissao", async () => {
    await createPatientAsDoctor(app, {
      nome: "Fernanda Rocha",
      telefone: "71955554444",
      motivoIndicacao: "Tratamento de manchas"
    });

    const doctorAuth = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const response = await request(app)
      .get("/api/patients")
      .set("Authorization", `Bearer ${doctorAuth.accessToken}`);

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });
});
