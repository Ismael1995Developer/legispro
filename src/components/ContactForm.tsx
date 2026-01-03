"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MaskedInput, masks } from "@/components/ui/MaskedInput";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Phone, Mail, MapPin, Clock } from "lucide-react";
import toast from "react-hot-toast";

const contactSchema = z.object({
  name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  email: z.string().email("Email inválido"),
  phone: z.string().min(10, "Telefone deve ter pelo menos 10 dígitos"),
  subject: z.string().min(5, "Assunto deve ter pelo menos 5 caracteres"),
  message: z.string().min(10, "Mensagem deve ter pelo menos 10 caracteres"),
  lgpdConsent: z.boolean().refine((val) => val === true, {
    message: "Você deve concordar com o tratamento dos seus dados pessoais",
  }),
  marketingConsent: z.boolean().optional(),
});

type ContactFormData = z.infer<typeof contactSchema>;

export default function ContactForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
  });

  const onSubmit = async (data: ContactFormData) => {
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        // Mensagem mais amigável para erro de configuração
        if (result.error === "SMTP_NOT_CONFIGURED") {
          toast.error(
            "Serviço de email temporariamente indisponível. Por favor, entre em contato diretamente pelo telefone ou email.",
          );
          return;
        }

        toast.error(result.message || "Erro ao enviar mensagem");
        return;
      }

      toast.success(
        result.message ||
          "Mensagem enviada com sucesso! Entraremos em contato em breve.",
      );
      reset();
    } catch (error) {
      console.error("Erro ao enviar formulário:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Erro ao enviar mensagem. Tente novamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Informações de Contato */}
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Entre em Contato
          </h2>
          <p className="text-gray-600">
            Estamos prontos para ajudá-lo com suas questões jurídicas. Entre em
            contato conosco através dos canais abaixo ou preencha o formulário.
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center space-x-3">
            <Phone className="h-5 w-5 text-primary" />
            <div>
              <p className="font-semibold text-gray-900">Telefone</p>
              <p className="text-gray-600">(54) 9214-3922</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <Mail className="h-5 w-5 text-primary" />
            <div>
              <p className="font-semibold text-gray-900">Email</p>
              <p className="text-gray-600">advkarinecorreia@gmail.com</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <MapPin className="h-5 w-5 text-primary" />
            <div>
              <p className="font-semibold text-gray-900">Endereço</p>
              <p className="text-gray-600">Caxias do Sul - RS</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <Clock className="h-5 w-5 text-primary" />
            <div>
              <p className="font-semibold text-gray-900">
                Horário de Atendimento
              </p>
              <p className="text-gray-600">Seg. a Sex., 9h às 18h</p>
            </div>
          </div>
        </div>
      </div>

      {/* Formulário */}
      <Card>
        <CardHeader>
          <CardTitle>Envie sua Mensagem</CardTitle>
          <CardDescription>
            Preencha o formulário abaixo e entraremos em contato em até 24
            horas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="name"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Nome Completo *
                </label>
                <Input
                  id="name"
                  {...register("name")}
                  className={errors.name ? "border-red-500" : ""}
                  placeholder="Seu nome completo"
                />
                {errors.name && (
                  <p className="text-red-500 text-xs mt-1">
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Email *
                </label>
                <Input
                  id="email"
                  type="email"
                  {...register("email")}
                  className={errors.email ? "border-red-500" : ""}
                  placeholder="seu@email.com"
                />
                {errors.email && (
                  <p className="text-red-500 text-xs mt-1">
                    {errors.email.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="phone"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Telefone *
                </label>
                <MaskedInput
                  {...register("phone")}
                  id="phone"
                  mask={masks.cellphone}
                  placeholder="(54) 99999-9999"
                  error={errors.phone?.message}
                />
              </div>

              <div>
                <label
                  htmlFor="subject"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Assunto *
                </label>
                <Input
                  id="subject"
                  {...register("subject")}
                  className={errors.subject ? "border-red-500" : ""}
                  placeholder="Assunto da sua consulta"
                />
                {errors.subject && (
                  <p className="text-red-500 text-xs mt-1">
                    {errors.subject.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="message"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Mensagem *
              </label>
              <Textarea
                id="message"
                {...register("message")}
                className={errors.message ? "border-red-500" : ""}
                placeholder="Descreva sua questão jurídica..."
                rows={4}
              />
              {errors.message && (
                <p className="text-red-500 text-xs mt-1">
                  {errors.message.message}
                </p>
              )}
            </div>

            {/* Consentimento LGPD */}
            <div className="space-y-4 p-4 bg-gray-50 rounded-lg">
              <div className="flex items-start space-x-3">
                <input
                  type="checkbox"
                  id="lgpdConsent"
                  {...register("lgpdConsent")}
                  className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded mt-1"
                />
                <label htmlFor="lgpdConsent" className="text-sm text-gray-700">
                  <span className="font-semibold">
                    Concordo com o tratamento dos meus dados pessoais *
                  </span>
                  <br />
                  <span className="text-xs text-gray-600">
                    Autorizo o tratamento dos meus dados pessoais conforme a{" "}
                    <a
                      href="/politicas/privacidade"
                      className="text-primary hover:underline"
                      target="_blank"
                    >
                      Política de Privacidade
                    </a>
                    . Seus dados serão utilizados exclusivamente para responder
                    sua consulta e não serão compartilhados com terceiros.
                  </span>
                </label>
              </div>
              {errors.lgpdConsent && (
                <p className="text-red-500 text-xs">
                  {errors.lgpdConsent.message}
                </p>
              )}

              <div className="flex items-start space-x-3">
                <input
                  type="checkbox"
                  id="marketingConsent"
                  {...register("marketingConsent")}
                  className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded mt-1"
                />
                <label
                  htmlFor="marketingConsent"
                  className="text-sm text-gray-700"
                >
                  <span className="font-semibold">
                    Desejo receber informações sobre serviços jurídicos
                  </span>
                  <br />
                  <span className="text-xs text-gray-600">
                    (Opcional) Autorizo o envio de informações sobre novos
                    serviços, artigos jurídicos e atualizações legais.
                  </span>
                </label>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full text-white"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Enviando..." : "Enviar Mensagem"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
