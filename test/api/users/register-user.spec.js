const request = require("supertest");
const { expect } = require("chai");
const { loadFreshApp } = require("../../helpers/loadFreshApp");

async function loginAs(app, credentials) {
  const response = await request(app)
    .post("/api/auth/login")
    .send(credentials);

  expect(response.status).to.equal(200);
  expect(response.body).to.have.property("accessToken");

  return response.body.accessToken;
}

describe("User Story #5 - Registro de usuario", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("cadastra usuario com perfil medico", async () => {
    const token = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    const payload = {
      nome: "Dr. Carlos Silva",
      login: "carlos.medico",
      senha: "medico12345",
      perfil: "medico"
    };

    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send(payload);

    expect(response.status).to.equal(201);
    expect(response.body).to.include({
      nome: payload.nome,
      login: payload.login,
      perfil: payload.perfil
    });
    expect(response.body).to.have.property("id").that.is.a("string");
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.not.have.property("senha");
  });

  it("cadastra usuario com perfil secretaria", async () => {
    const token = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nome: "Ana Souza",
        login: "ana.secretaria",
        senha: "secretaria12345",
        perfil: "secretaria"
      });

    expect(response.status).to.equal(201);
    expect(response.body).to.include({
      nome: "Ana Souza",
      login: "ana.secretaria",
      perfil: "secretaria"
    });
    expect(response.body).to.have.property("id").that.is.a("string");
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.not.have.property("senha");
  });

  it("nao permite cadastro com login ja existente", async () => {
    const token = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nome: "Dr. Carlos Silva",
        login: "carlos.medico",
        senha: "medico12345",
        perfil: "medico"
      });

    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nome: "Outro Usuario",
        login: "carlos.medico",
        senha: "outrasenha123",
        perfil: "medico"
      });

    expect(response.status).to.equal(409);
    expect(response.body).to.deep.equal({
      message: "Login ja cadastrado.",
      code: "USER_LOGIN_CONFLICT"
    });
  });

  it("nao permite cadastro sem campos obrigatorios", async () => {
    const token = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nome: "",
        login: "",
        senha: "",
        perfil: ""
      });

    expect(response.status).to.equal(400);
    expect(response.body).to.include({
      message: "Dados invalidos.",
      code: "VALIDATION_ERROR"
    });
    expect(response.body.fieldErrors).to.deep.include.members([
      { field: "nome", message: "Campo obrigatorio." },
      { field: "login", message: "Campo obrigatorio." },
      { field: "senha", message: "Campo obrigatorio." },
      { field: "perfil", message: "Perfil invalido." }
    ]);
  });

  it("nao permite cadastro com perfil fora dos perfis aceitos", async () => {
    const token = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nome: "Usuario Invalido",
        login: "usuario.invalido",
        senha: "senha12345",
        perfil: "paciente"
      });

    expect(response.status).to.equal(400);
    expect(response.body).to.include({
      message: "Dados invalidos.",
      code: "VALIDATION_ERROR"
    });
    expect(response.body.fieldErrors).to.deep.equal([
      { field: "perfil", message: "Perfil invalido." }
    ]);
  });

  it("permite acesso ao sistema apos criacao do usuario", async () => {
    const adminToken = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    const payload = {
      nome: "Ana Souza",
      login: "ana.secretaria",
      senha: "secretaria12345",
      perfil: "secretaria"
    };

    const createResponse = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);

    expect(createResponse.status).to.equal(201);

    const response = await request(app)
      .post("/api/auth/login")
      .send({
        login: payload.login,
        senha: payload.senha
      });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      tokenType: "Bearer",
      expiresIn: 3600
    });
    expect(response.body).to.have.property("accessToken").that.is.a("string");
    expect(response.body.user).to.include({
      nome: payload.nome,
      login: payload.login,
      perfil: payload.perfil
    });
    expect(response.body.user).to.have.property("id").that.is.a("string");
    expect(response.body.user).to.have.property("createdAt").that.is.a("string");
  });
});
