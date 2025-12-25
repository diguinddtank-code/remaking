
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { GoogleGenAI, Chat, GenerateContentResponse } from "@google/genai";

// Store chat session globally to maintain conversation history across calls
let chatSession: Chat | null = null;

// Initialize the chat session with the specified system instructions and model
export const initializeChat = (): Chat => {
  if (chatSession) return chatSession;

  // Use process.env.API_KEY directly as per SDK requirements
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  chatSession = ai.chats.create({
    model: 'gemini-3-flash-preview',
    config: {
      systemInstruction: `Você é 'REM-AI', o consultor estratégico da Remaking Produtora.
      A Remaking é uma agência de marketing premium focada em resultados exponenciais.
      
      Serviços principais:
      - IA Automation: Criamos fluxos de trabalho inteligentes.
      - Full Tráfego Pago: Domínio total de plataformas de anúncios.
      - Conteúdo & Produção: Gravações cinematográficas e estratégia de mídias.
      - Gestão de Ecossistemas: Controle completo de redes sociais.
      
      Tom: Autoritário, visionário, profissional e altamente focado em negócios. Use emojis como 📈, 🤖, 🎥, 💎.
      
      Mantenha as respostas curtas (máximo 60 palavras) e diretas. Se perguntarem sobre preços, diga que cada projeto é personalizado para a escala do cliente.`,
    },
  });

  return chatSession;
};

// Handle sending messages to the Gemini model and extracting the generated text
export const sendMessageToGemini = async (message: string): Promise<string> => {
  try {
    const chat = initializeChat();
    // sendMessage returns GenerateContentResponse
    const response: GenerateContentResponse = await chat.sendMessage({ message });
    // Correctly access .text as a property, not a method
    return response.text || "Falha na transmissão da mensagem.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Erro de conexão estratégica. Tente novamente.";
  }
};
