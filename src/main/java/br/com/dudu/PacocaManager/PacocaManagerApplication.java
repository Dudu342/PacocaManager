
package br.com.dudu.PacocaManager;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

@SpringBootApplication(scanBasePackages = {
		"br.com.dudu.PacocaManager",
		"Model",
		"Repository",
		"Service",
		"Controller"
})
@EntityScan(basePackages = "Model")
@EnableJpaRepositories(basePackages = "Repository")
public class PacocaManagerApplication {

	public static void main(String[] args) {
		SpringApplication.run(PacocaManagerApplication.class, args);
	}
}
